from django.db import models, transaction
from django.utils import timezone
from decimal import Decimal

class Producto(models.Model):
    """
    Tabla Producto (Maestro de Balones GLP):
    Representa los tipos de balones comercializados por FranNico E.I.R.L.
    
    Campos según contexto de negocio (Sección 5):
    - nombre: Nombre comercial (Ej. 'Solgas 10kg', 'Masgas 45kg')
    - tipo_balon: Válvula / modelo comercial ('mg' -> Manual Gas, 'pg' -> Premium/45kg, 'sg' -> Seguro Gas)
    - marca: 'Solgas', 'Masgas', etc.
    - tamano: '10 kg', '45 kg', etc.
    - precio_actual: Precio de venta al público vigente
    - activo: Si el producto está disponible en operaciones
    
    REGLA DE NEGOCIO CLAVE:
    El stock NO se almacena de forma estática en columnas fijas.
    Se calcula dinámicamente mediante @property properties evaluando
    el historial de MovimientoInventario y los Préstamos activos.
    """
    TIPO_BALON_CHOICES = [
        ('mg', 'MG - Válvula Normal (Rosca)'),
        ('sg', 'SG - Válvula Premium (Click-on / Clip-on)'),
        ('pg', 'PG - Balón Industrial 45kg'),
    ]

    nombre = models.CharField(max_length=100, verbose_name='Nombre comercial')
    tipo_balon = models.CharField(max_length=10, choices=TIPO_BALON_CHOICES, verbose_name='Tipo de válvula/balón')
    marca = models.CharField(max_length=50, verbose_name='Marca de GLP')
    tamano = models.CharField(max_length=20, default='10 kg', verbose_name='Tamaño / Capacidad')
    precio_actual = models.DecimalField(max_digits=8, decimal_places=2, verbose_name='Precio actual (S/)')
    activo = models.BooleanField(default=True, verbose_name='¿Activo para venta?')
    creado_el = models.DateTimeField(auto_now_add=True)
    actualizado_el = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Producto'
        verbose_name_plural = 'Productos'
        ordering = ['marca', 'tamano', 'tipo_balon']

    def __str__(self):
        return f"{self.marca} {self.tamano} ({self.tipo_balon.upper()}) - S/ {self.precio_actual}"

    # =========================================================================
    # CÁLCULOS DINÁMICOS DE STOCK (INVENTARIO NO ESTÁTICO)
    # =========================================================================

    @property
    def stock_llenos(self) -> int:
        """
        Calcula el stock actual de balones LLENOS:
        (+) INGRESO de balones llenos (descarga de camión / planta)
        (-) SALIDA de balones llenos (despacho a ruta / ventas)
        (-) PRESTAMO de balones llenos (cliente retira lleno sin dejar vacío)
        (+/-) AJUSTE de balones llenos (regularizaciones de inventario)
        """
        from apps.inventario.models import MovimientoInventario

        movimientos = MovimientoInventario.objects.filter(producto=self, estado_balon='LLENO')

        ingresos = movimientos.filter(
            tipo_movimiento__in=['INGRESO', 'CARGA_INICIAL']
        ).aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0
        salidas = movimientos.filter(tipo_movimiento='SALIDA').aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0
        ventas = movimientos.filter(tipo_movimiento='VENTA').aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0
        prestamos = movimientos.filter(tipo_movimiento='PRESTAMO').aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0

        # En ajustes: si la cantidad fue positiva suma, si fue negativa resta
        ajustes_pos = movimientos.filter(tipo_movimiento='AJUSTE', cantidad__gt=0).aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0
        ajustes_neg = movimientos.filter(tipo_movimiento='AJUSTE', cantidad__lt=0).aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0

        total = ingresos - salidas - ventas - prestamos + ajustes_pos + ajustes_neg
        return max(0, total)

    @property
    def stock_vacios(self) -> int:
        """
        Calcula el stock actual de balones VACÍOS en almacén:
        (+) INGRESO de vacíos (retorno de vacíos de ruta / compra de envases)
        (+) DEVOLUCION (cuando el cliente devuelve el balón prestado, entra como vacío)
        (-) SALIDA de vacíos (envío de balones vacíos al camión para recarga en planta)
        (+/-) AJUSTE de vacíos
        """
        from apps.inventario.models import MovimientoInventario

        movimientos = MovimientoInventario.objects.filter(producto=self, estado_balon='VACIO')

        ingresos = movimientos.filter(
            tipo_movimiento__in=['INGRESO', 'CARGA_INICIAL']
        ).aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0
        devoluciones = movimientos.filter(tipo_movimiento='DEVOLUCION').aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0
        recepciones = movimientos.filter(tipo_movimiento='RECEPCION_VACIO').aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0
        salidas = movimientos.filter(
            tipo_movimiento__in=['SALIDA', 'SALIDA_PLANTA']
        ).aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0

        ajustes_pos = movimientos.filter(tipo_movimiento='AJUSTE', cantidad__gt=0).aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0
        ajustes_neg = movimientos.filter(tipo_movimiento='AJUSTE', cantidad__lt=0).aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0

        total = ingresos + devoluciones + recepciones - salidas + ajustes_pos + ajustes_neg
        return max(0, total)

    @property
    def stock_prestados(self) -> int:
        """
        Calcula la cantidad de balones que se encuentran actualmente en poder
        de los clientes en calidad de PRÉSTAMO ACTIVO (sin devolver).
        """
        from apps.inventario.models import Prestamo

        total = Prestamo.objects.filter(producto=self, estado='ACTIVO').aggregate(models.Sum('cantidad'))['cantidad__sum'] or 0
        return total

    @property
    def stock_total(self) -> int:
        """
        Total de cilindros físicos propiedad de la empresa (llenos + vacíos en patio + en la calle prestados).
        """
        return self.stock_llenos + self.stock_vacios + self.stock_prestados

    # =========================================================================
    # GESTIÓN ATÓMICA DE PRECIOS E HISTORIAL
    # =========================================================================

    @transaction.atomic
    def actualizar_precio(self, nuevo_precio: Decimal, fecha_inicio=None):
        """
        Actualiza el precio de venta actual del producto y registra el cambio
        en la tabla PrecioHistorico, cerrando el período del precio anterior.
        Garantiza que ventas y préstamos pasados no alteren su costo base (RN-02 / RF-PRO-02).
        """
        hoy = fecha_inicio or timezone.now().date()
        
        # 1. Cerrar vigencia del precio histórico anterior si existe
        ultimo_historico = self.precios_historicos.filter(fecha_fin__isnull=True).order_by('-fecha_inicio').first()
        if ultimo_historico:
            ultimo_historico.fecha_fin = hoy
            ultimo_historico.save(update_fields=['fecha_fin'])

        # 2. Registrar el nuevo registro en el historial
        PrecioHistorico.objects.create(
            producto=self,
            precio=nuevo_precio,
            fecha_inicio=hoy,
            fecha_fin=None
        )

        # 3. Actualizar el precio vigente en el maestro
        self.precio_actual = nuevo_precio
        self.save(update_fields=['precio_actual', 'actualizado_el'])
        return self


class PrecioHistorico(models.Model):
    """
    Tabla PrecioHistorico (Historial de Precios de Balones):
    Permite registrar la evolución del precio en el tiempo y calcular
    márgenes y ventas pasadas sin inconsistencias históricas.
    """
    producto = models.ForeignKey(
        Producto,
        on_delete=models.CASCADE,
        related_name='precios_historicos',
        verbose_name='Producto'
    )
    precio = models.DecimalField(max_digits=8, decimal_places=2, verbose_name='Precio histórico (S/)')
    fecha_inicio = models.DateField(default=timezone.now, verbose_name='Fecha de inicio de vigencia')
    fecha_fin = models.DateField(null=True, blank=True, verbose_name='Fecha de fin de vigencia (opcional)')
    creado_el = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Precio Histórico'
        verbose_name_plural = 'Precios Históricos'
        ordering = ['-fecha_inicio']

    def __str__(self):
        vigencia = f"hasta {self.fecha_fin}" if self.fecha_fin else "vigente"
        return f"{self.producto.nombre}: S/ {self.precio} (desde {self.fecha_inicio} {vigencia})"
