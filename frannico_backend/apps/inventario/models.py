from django.db import models, transaction
from django.conf import settings
from django.utils import timezone
from datetime import timedelta
from apps.productos.models import Producto
from apps.clientes.models import Cliente

class MovimientoInventario(models.Model):
    """
    Tabla MovimientoInventario:
    Registra cada evento físico que afecta la existencia de balones en la empresa.
    
    Reglas de Negocio:
    - INGRESO: Balones llenos llegados de planta o vacíos recogidos de ruta/comprados.
    - SALIDA: Balones llenos enviados a reparto o vacíos devueltos a planta para recarga.
    - PRESTAMO: Generado automáticamente cuando un cliente retira un balón lleno sin dejar vacío.
    - DEVOLUCION: Generado automáticamente cuando el cliente devuelve el balón prestado (entra como vacío).
    - AJUSTE: Regularización de inventario físico por mermas, pérdidas o inventario inicial.
    """
    class TipoMovimiento(models.TextChoices):
        INGRESO = 'INGRESO', 'Ingreso al Almacén'
        SALIDA = 'SALIDA', 'Salida del Almacén'
        PRESTAMO = 'PRESTAMO', 'Préstamo a Cliente'
        DEVOLUCION = 'DEVOLUCION', 'Devolución de Préstamo'
        AJUSTE = 'AJUSTE', 'Ajuste de Inventario'
        VENTA = 'VENTA', 'Venta (llenos que salen en reparto)'
        RECEPCION_VACIO = 'RECEPCION_VACIO', 'Recepción de vacío del cliente'
        SALIDA_PLANTA = 'SALIDA_PLANTA', 'Salida de vacíos a planta'
        CARGA_INICIAL = 'CARGA_INICIAL', 'Carga inicial RN-09'

    class EstadoBalon(models.TextChoices):
        LLENO = 'LLENO', 'Balón Lleno'
        VACIO = 'VACIO', 'Balón Vacío'

    producto = models.ForeignKey(
        Producto,
        on_delete=models.PROTECT,
        related_name='movimientos',
        verbose_name='Producto / Balón'
    )
    tipo_movimiento = models.CharField(
        max_length=20,
        choices=TipoMovimiento.choices,
        verbose_name='Tipo de Movimiento'
    )
    estado_balon = models.CharField(
        max_length=10,
        choices=EstadoBalon.choices,
        default=EstadoBalon.LLENO,
        verbose_name='Estado del Balón'
    )
    cantidad = models.PositiveIntegerField(
        verbose_name='Cantidad de Balones'
    )
    usuario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='movimientos_inventario',
        verbose_name='Usuario responsable'
    )
    fecha_hora = models.DateTimeField(
        default=timezone.now,
        verbose_name='Fecha y Hora del Movimiento'
    )
    motivo = models.TextField(
        blank=True,
        null=True,
        verbose_name='Motivo u Observación'
    )
    venta = models.ForeignKey(
        'ventas.Venta',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='movimientos',
        verbose_name='Venta de origen'
    )
    prestamo = models.ForeignKey(
        'inventario.Prestamo',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='movimientos',
        verbose_name='Préstamo de origen'
    )
    proveedor = models.CharField(max_length=150, blank=True, null=True, verbose_name='Proveedor / Planta')
    documento_ref = models.CharField(max_length=50, blank=True, null=True, verbose_name='Documento de referencia')

    class Meta:
        verbose_name = 'Movimiento de Inventario'
        verbose_name_plural = 'Movimientos de Inventario'
        ordering = ['-fecha_hora']

    def __str__(self):
        return f"{self.tipo_movimiento} ({self.estado_balon}): {self.cantidad} {self.producto.nombre}"


class Prestamo(models.Model):
    """
    Tabla Prestamo:
    Gestiona balones entregados a clientes en condición de préstamo
    (el cliente se lleva el balón lleno sin entregar el envase vacío a cambio).
    
    Reglas de Negocio Clave (RN-03 / RF-INV-05 / RF-INV-06):
    - Al crearse, descuenta del stock de llenos mediante un MovimientoInventario de tipo PRESTAMO.
    - Si no se especifica 'fecha_compromiso_devolucion', el sistema asigna automáticamente la fecha actual + 7 días.
    - Al devolverse, se actualiza el estado a DEVUELTO y se genera un MovimientoInventario
      de tipo DEVOLUCION (sumando al stock de vacíos en almacén).
    - Todo esto envuelto en transaction.atomic() para asegurar consistencia patrimonial.
    """
    class EstadoPrestamo(models.TextChoices):
        ACTIVO = 'ACTIVO', 'Activo (En poder del cliente)'
        DEVUELTO = 'DEVUELTO', 'Devuelto'

    cliente = models.ForeignKey(
        Cliente,
        on_delete=models.PROTECT,
        related_name='prestamos',
        verbose_name='Cliente'
    )
    producto = models.ForeignKey(
        Producto,
        on_delete=models.PROTECT,
        related_name='prestamos',
        verbose_name='Producto'
    )
    cantidad = models.PositiveIntegerField(
        default=1,
        verbose_name='Cantidad de balones prestados'
    )
    repartidor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='prestamos_registrados',
        verbose_name='Repartidor / Chofer'
    )
    fecha_prestamo = models.DateTimeField(
        default=timezone.now,
        verbose_name='Fecha y hora del préstamo'
    )
    fecha_compromiso_devolucion = models.DateField(
        null=True,
        blank=True,
        verbose_name='Fecha de compromiso de devolución'
    )
    estado = models.CharField(
        max_length=20,
        choices=EstadoPrestamo.choices,
        default=EstadoPrestamo.ACTIVO,
        verbose_name='Estado del préstamo'
    )
    fecha_devolucion = models.DateTimeField(
        null=True,
        blank=True,
        verbose_name='Fecha real de devolución'
    )
    venta_origen = models.ForeignKey(
        'ventas.Venta',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='prestamos',
        verbose_name='Venta de origen (RN-17)'
    )
    pedido = models.ForeignKey(
        'reparto.Pedido',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='prestamos',
        verbose_name='Pedido de origen'
    )
    es_saldo_inicial = models.BooleanField(default=False, verbose_name='Préstamo de carga inicial')
    producto_devuelto = models.ForeignKey(
        Producto,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='devoluciones_recibidas',
        verbose_name='Producto devuelto (RN-16)'
    )

    class Meta:
        verbose_name = 'Préstamo de Balón'
        verbose_name_plural = 'Préstamos de Balones'
        ordering = ['-fecha_prestamo']

    def __str__(self):
        return f"Préstamo #{self.id}: {self.cantidad}x {self.producto.nombre} a {self.cliente.nombre} ({self.estado})"

    # =========================================================================
    # LÓGICA DE DÍAS DE ATRASO Y FECHA DE COMPROMISO
    # =========================================================================

    def clean(self):
        super().clean()
        # RN-03: Asignar automáticamente fecha compromiso si viene vacía (+7 días)
        if not self.fecha_compromiso_devolucion:
            base_date = self.fecha_prestamo.date() if self.fecha_prestamo else timezone.now().date()
            self.fecha_compromiso_devolucion = base_date + timedelta(days=7)

    @property
    def dias_atraso(self) -> int:
        """
        Retorna los días transcurridos desde la fecha de compromiso si ya venció.
        Si aún está en plazo, retorna 0 o número negativo según convención.
        """
        if self.estado != self.EstadoPrestamo.ACTIVO:
            return 0
        if not self.fecha_compromiso_devolucion:
            return 0
        hoy = timezone.now().date()
        diferencia = (hoy - self.fecha_compromiso_devolucion).days
        return max(0, diferencia)

    @property
    def esta_vencido(self) -> bool:
        return self.dias_atraso > 0

    # =========================================================================
    # MÉTODOS TRANSACCIONALES
    # =========================================================================

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        # Asignar fecha compromiso por defecto si es nuevo y no se indicó
        if not self.fecha_compromiso_devolucion:
            base_date = self.fecha_prestamo.date() if self.fecha_prestamo else timezone.now().date()
            self.fecha_compromiso_devolucion = base_date + timedelta(days=7)

        with transaction.atomic():
            super().save(*args, **kwargs)

            # RN-17/B-13: si el préstamo viene de una venta o de la carga inicial,
            # los llenos ya salieron (o ya están contados), así que no se descuentan otra vez.
            if is_new and not self.venta_origen_id and not self.es_saldo_inicial:
                MovimientoInventario.objects.create(
                    producto=self.producto,
                    tipo_movimiento=MovimientoInventario.TipoMovimiento.PRESTAMO,
                    estado_balon=MovimientoInventario.EstadoBalon.LLENO,
                    cantidad=self.cantidad,
                    usuario=self.repartidor,
                    prestamo=self,
                    motivo=f"Préstamo #{self.id} a cliente {self.cliente.nombre}"
                )

    @transaction.atomic
    def registrar_devolucion(self, usuario=None, producto_devuelto=None):
        """
        Registra la devolución del préstamo (RN-16):
        1. Valida que esté ACTIVO.
        2. Acepta un vacío de otra marca siempre que el tamaño sea el mismo.
        3. Suma los vacíos al producto devuelto y cierra el préstamo.
        """
        if self.estado == self.EstadoPrestamo.DEVUELTO:
            raise ValueError(f"El préstamo #{self.id} ya fue devuelto previamente el {self.fecha_devolucion}.")

        destino = producto_devuelto or self.producto
        if destino.tamano != self.producto.tamano:
            raise ValueError(
                f"El balón devuelto debe ser del mismo tamaño ({self.producto.tamano}); "
                f"se indicó {destino.tamano}."
            )

        ahora = timezone.now()
        self.estado = self.EstadoPrestamo.DEVUELTO
        self.fecha_devolucion = ahora
        self.producto_devuelto = destino
        self.save(update_fields=['estado', 'fecha_devolucion', 'producto_devuelto'])

        movimiento = MovimientoInventario.objects.create(
            producto=destino,
            tipo_movimiento=MovimientoInventario.TipoMovimiento.DEVOLUCION,
            estado_balon=MovimientoInventario.EstadoBalon.VACIO,
            cantidad=self.cantidad,
            usuario=usuario or self.repartidor,
            prestamo=self,
            fecha_hora=ahora,
            motivo=f"Devolución de préstamo #{self.id} - Cliente: {self.cliente.nombre}"
        )
        return movimiento
