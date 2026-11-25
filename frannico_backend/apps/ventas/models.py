from datetime import timedelta
from decimal import Decimal

from django.db import models, transaction
from django.utils import timezone

from apps.clientes.models import Cliente
from apps.usuarios.models import User


class Venta(models.Model):
    """Venta interna (sin comprobantes, RN-08).

    El total y el saldo se recalculan en la capa de servicios dentro de
    ``transaction.atomic`` (B-12). Las ventas de saldo inicial no llevan
    DetalleVenta: representan una deuda heredada (B-07).
    """

    class Estado(models.TextChoices):
        PAGADA = 'PAGADA', 'Pagada'
        PARCIAL = 'PARCIAL', 'Pago parcial'
        FIADA = 'FIADA', 'Fiada'
        ANULADA = 'ANULADA', 'Anulada'

    cliente = models.ForeignKey(
        Cliente, on_delete=models.PROTECT, related_name='ventas', verbose_name='Cliente'
    )
    repartidor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='ventas',
        verbose_name='Repartidor responsable',
    )
    pedido = models.ForeignKey(
        'reparto.Pedido',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='ventas',
        verbose_name='Pedido de origen',
    )
    fecha_hora = models.DateTimeField(default=timezone.now, verbose_name='Fecha y hora')
    total = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    saldo_pendiente = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.FIADA)
    fecha_compromiso_pago = models.DateField(null=True, blank=True, verbose_name='Fecha compromiso de pago')
    observaciones = models.TextField(blank=True, null=True)
    es_saldo_inicial = models.BooleanField(default=False, verbose_name='Deuda de carga inicial')
    anulada_por = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='ventas_anuladas',
    )
    fecha_anulacion = models.DateTimeField(null=True, blank=True)
    motivo_anulacion = models.TextField(blank=True, null=True)
    client_uuid = models.CharField(
        max_length=64, null=True, blank=True, unique=True, verbose_name='UUID de idempotencia'
    )

    class Meta:
        verbose_name = 'Venta'
        verbose_name_plural = 'Ventas'
        ordering = ['-fecha_hora']

    def __str__(self):
        return f"Venta #{self.id} - {self.cliente} - S/ {self.total} ({self.estado})"

    @property
    def total_pagado(self):
        return sum((pago.monto for pago in self.pagos.all()), Decimal('0.00'))

    @property
    def fecha_limite_pago(self):
        """Fecha de compromiso o, si no se fijó, la venta + 7 días (RF-VEN-11)."""
        if self.fecha_compromiso_pago:
            return self.fecha_compromiso_pago
        fecha_venta = timezone.localdate(self.fecha_hora) if self.fecha_hora else timezone.localdate()
        return fecha_venta + timedelta(days=7)

    @property
    def dias_atraso(self):
        """Días transcurridos desde la fecha límite; 0 si está pagada o anulada."""
        if self.estado == self.Estado.ANULADA or self.saldo_pendiente <= Decimal('0.00'):
            return 0
        return max(0, (timezone.localdate() - self.fecha_limite_pago).days)

    @property
    def esta_vencida(self):
        return self.dias_atraso > 0

    @transaction.atomic
    def recalcular(self):
        """Recalcula total, saldo y estado a partir de detalles y pagos (RN-05/RN-19)."""
        if not self.es_saldo_inicial:
            self.total = sum(
                (detalle.cantidad * detalle.precio_unitario for detalle in self.detalles.all()),
                Decimal('0.00'),
            )
        pagado = self.total_pagado
        self.saldo_pendiente = max(Decimal('0.00'), self.total - pagado)
        if self.estado == self.Estado.ANULADA:
            pass
        elif self.saldo_pendiente == 0:
            self.estado = self.Estado.PAGADA
        elif pagado > 0:
            self.estado = self.Estado.PARCIAL
        else:
            self.estado = self.Estado.FIADA
        self.save(update_fields=['total', 'saldo_pendiente', 'estado'])
        return self

    @transaction.atomic
    def anular(self, motivo, usuario=None):
        """RN-14: solo el dueño (validado en la vista), con motivo y sin borrar registros."""
        if self.estado == self.Estado.ANULADA:
            raise ValueError('La venta ya está anulada.')
        if self.pagos.exists():
            raise ValueError('No se puede anular una venta con pagos recibidos (respuesta Q6).')
        self.estado = self.Estado.ANULADA
        self.motivo_anulacion = motivo
        self.fecha_anulacion = timezone.now()
        self.anulada_por = usuario
        self.save(update_fields=['estado', 'motivo_anulacion', 'fecha_anulacion', 'anulada_por'])
        return self


class DetalleVenta(models.Model):
    venta = models.ForeignKey(Venta, on_delete=models.CASCADE, related_name='detalles')
    producto = models.ForeignKey(
        'productos.Producto', on_delete=models.PROTECT, related_name='detalles_venta'
    )
    cantidad = models.PositiveIntegerField()
    precio_unitario = models.DecimalField(max_digits=8, decimal_places=2, verbose_name='Precio histórico')
    vacios_recibidos = models.PositiveIntegerField(default=0, verbose_name='Vacíos recibidos en intercambio')

    class Meta:
        verbose_name = 'Detalle de venta'
        verbose_name_plural = 'Detalles de venta'

    @property
    def subtotal(self):
        return self.cantidad * self.precio_unitario


class Pago(models.Model):
    """Pago parcial. Los vales FISE quedan PENDIENTE hasta que el dueño los concilia (RN-06)."""

    class Metodo(models.TextChoices):
        EFECTIVO = 'EFECTIVO', 'Efectivo'
        YAPE = 'YAPE', 'Yape'
        FISE = 'FISE', 'Vale FISE'

    class Conciliacion(models.TextChoices):
        NO_APLICA = 'NO_APLICA', 'No aplica'
        PENDIENTE = 'PENDIENTE', 'Pendiente de conciliar'
        CONCILIADO = 'CONCILIADO', 'Conciliado'

    venta = models.ForeignKey(Venta, on_delete=models.CASCADE, related_name='pagos')
    monto = models.DecimalField(max_digits=10, decimal_places=2)
    metodo = models.CharField(max_length=20, choices=Metodo.choices)
    fecha_hora = models.DateTimeField(default=timezone.now)
    numero_operacion = models.CharField(max_length=50, blank=True, null=True, verbose_name='N.º de operación (Yape)')
    estado_conciliacion = models.CharField(
        max_length=20,
        choices=Conciliacion.choices,
        default=Conciliacion.NO_APLICA,
    )
    registrado_por = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pagos_registrados',
    )
    fecha_conciliacion = models.DateTimeField(null=True, blank=True)
    conciliado_por = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pagos_conciliados',
    )
    observacion = models.TextField(blank=True, null=True)
    client_uuid = models.CharField(
        max_length=64, null=True, blank=True, unique=True, verbose_name='UUID de idempotencia'
    )

    class Meta:
        verbose_name = 'Pago'
        verbose_name_plural = 'Pagos'
        ordering = ['-fecha_hora']

    def save(self, *args, **kwargs):
        if self.metodo == self.Metodo.FISE and self._state.adding:
            self.estado_conciliacion = self.Conciliacion.PENDIENTE
        elif self.metodo != self.Metodo.FISE and self._state.adding:
            self.estado_conciliacion = self.Conciliacion.NO_APLICA
        super().save(*args, **kwargs)

    @transaction.atomic
    def conciliar(self, usuario):
        if self.metodo != self.Metodo.FISE:
            raise ValueError('Solo los vales FISE se concilian.')
        if self.estado_conciliacion == self.Conciliacion.CONCILIADO:
            raise ValueError('El vale ya fue conciliado.')
        self.estado_conciliacion = self.Conciliacion.CONCILIADO
        self.fecha_conciliacion = timezone.now()
        self.conciliado_por = usuario
        self.save(update_fields=['estado_conciliacion', 'fecha_conciliacion', 'conciliado_por'])
        return self
