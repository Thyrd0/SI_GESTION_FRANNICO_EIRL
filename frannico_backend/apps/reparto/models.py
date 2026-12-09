from decimal import Decimal

from django.db import models, transaction
from django.utils import timezone

from apps.clientes.models import Cliente
from apps.productos.models import Producto
from apps.usuarios.models import User


class Zona(models.Model):
    """Catálogo de direcciones/zonas frecuentes (respuesta Q8)."""

    nombre = models.CharField(max_length=100, unique=True, verbose_name='Nombre de la zona')
    direccion_referencia = models.TextField(blank=True, null=True, verbose_name='Dirección / referencia')
    activo = models.BooleanField(default=True)

    class Meta:
        verbose_name = 'Zona de reparto'
        verbose_name_plural = 'Zonas de reparto'
        ordering = ['nombre']

    def __str__(self):
        return self.nombre


class Pedido(models.Model):
    class Estado(models.TextChoices):
        PENDIENTE = 'PENDIENTE', 'Por entregar'
        ENTREGADO = 'ENTREGADO', 'Entregado'
        NO_ENTREGADO = 'NO_ENTREGADO', 'No entregado'

    cliente = models.ForeignKey(
        Cliente,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='pedidos',
        verbose_name='Cliente (opcional si es casual)',
    )
    zona = models.ForeignKey(
        Zona,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pedidos',
        verbose_name='Zona del catálogo',
    )
    direccion = models.CharField(max_length=250, verbose_name='Dirección de entrega')
    referencia = models.CharField(max_length=250, blank=True, null=True, verbose_name='Referencia')
    repartidor = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pedidos_asignados',
        verbose_name='Repartidor asignado',
    )
    fecha = models.DateTimeField(default=timezone.now, verbose_name='Fecha del pedido')
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.PENDIENTE)
    motivo_no_entrega = models.TextField(blank=True, null=True)
    entregado_el = models.DateTimeField(null=True, blank=True)
    venta = models.ForeignKey(
        'ventas.Venta',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pedido_origen',
    )
    registrado_por = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pedidos_registrados',
    )

    class Meta:
        verbose_name = 'Pedido'
        verbose_name_plural = 'Pedidos'
        ordering = ['fecha']

    def __str__(self):
        return f"Pedido #{self.id} - {self.cliente or self.direccion} ({self.estado})"

    @property
    def total(self):
        return sum(
            (detalle.cantidad * detalle.precio_unitario for detalle in self.detalles.all()),
            Decimal('0.00'),
        )


class PedidoDetalle(models.Model):
    pedido = models.ForeignKey(Pedido, on_delete=models.CASCADE, related_name='detalles')
    producto = models.ForeignKey(Producto, on_delete=models.PROTECT, related_name='detalles_pedido')
    cantidad = models.PositiveIntegerField()
    precio_unitario = models.DecimalField(max_digits=8, decimal_places=2, verbose_name='Precio histórico')

    class Meta:
        verbose_name = 'Detalle de pedido'
        verbose_name_plural = 'Detalles de pedido'


class CierreCaja(models.Model):
    """RN-20/RF-REP-07: efectivo a rendir; Yape y FISE informativos; dueño cuadra."""

    class Estado(models.TextChoices):
        PENDIENTE = 'PENDIENTE', 'Pendiente de conciliación'
        CONCILIADO = 'CONCILIADO', 'Conciliado por el dueño'

    repartidor = models.ForeignKey(
        User, on_delete=models.PROTECT, related_name='cierres_caja', verbose_name='Repartidor'
    )
    fecha = models.DateField(default=timezone.now)
    total_ventas = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    total_efectivo = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    total_yape = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    total_fise_pendiente = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    total_fiado = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    efectivo_entregado = models.DecimalField(
        max_digits=10, decimal_places=2, default=Decimal('0.00'), verbose_name='Efectivo entregado al dueño'
    )
    diferencia = models.DecimalField(max_digits=10, decimal_places=2, default=Decimal('0.00'))
    estado = models.CharField(max_length=20, choices=Estado.choices, default=Estado.PENDIENTE)
    conciliado_por = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='cierres_conciliados',
    )
    fecha_conciliacion = models.DateTimeField(null=True, blank=True)
    observaciones = models.TextField(blank=True, null=True)
    creado_el = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Cierre de caja'
        verbose_name_plural = 'Cierres de caja'
        ordering = ['-fecha', '-creado_el']
        constraints = [
            models.UniqueConstraint(
                fields=['repartidor', 'fecha'], name='cierre_caja_unico_por_repartidor_fecha'
            )
        ]

    def __str__(self):
        return f"Cierre de {self.repartidor} - {self.fecha} ({self.estado})"

    @transaction.atomic
    def conciliar(self, usuario, efectivo_entregado=None, observaciones=None):
        if self.estado == self.Estado.CONCILIADO:
            raise ValueError('El cierre ya fue conciliado.')
        update_fields = ['estado', 'conciliado_por', 'fecha_conciliacion']
        if efectivo_entregado is not None:
            efectivo = Decimal(efectivo_entregado)
            if efectivo < 0:
                raise ValueError('El efectivo recibido no puede ser negativo.')
            self.efectivo_entregado = efectivo
            self.diferencia = efectivo - self.total_efectivo
            update_fields.extend(['efectivo_entregado', 'diferencia'])
        if observaciones is not None:
            self.observaciones = observaciones or None
            update_fields.append('observaciones')
        self.estado = self.Estado.CONCILIADO
        self.conciliado_por = usuario
        self.fecha_conciliacion = timezone.now()
        self.save(update_fields=update_fields)
        return self
