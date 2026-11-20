from decimal import Decimal

from rest_framework import serializers
from django.utils import timezone
from datetime import timedelta
from .models import MovimientoInventario, Prestamo
from apps.productos.models import Producto
from apps.clientes.models import Cliente
from apps.productos.serializers import ProductoSerializer
from apps.usuarios.models import User

class MovimientoInventarioSerializer(serializers.ModelSerializer):
    """
    Serializer para MovimientoInventario.
    Permite registrar entradas, salidas y ajustes manuales de almacén,
    así como visualizar movimientos automáticos (PRESTAMO, DEVOLUCION).
    """
    producto_nombre = serializers.ReadOnlyField(source='producto.nombre')
    producto_marca = serializers.ReadOnlyField(source='producto.marca')
    producto_tamano = serializers.ReadOnlyField(source='producto.tamano')
    usuario_nombre = serializers.SerializerMethodField()
    tipo_movimiento_display = serializers.CharField(source='get_tipo_movimiento_display', read_only=True)
    estado_balon_display = serializers.CharField(source='get_estado_balon_display', read_only=True)

    class Meta:
        model = MovimientoInventario
        fields = [
            'id',
            'producto',
            'producto_nombre',
            'producto_marca',
            'producto_tamano',
            'tipo_movimiento',
            'tipo_movimiento_display',
            'estado_balon',
            'estado_balon_display',
            'cantidad',
            'usuario',
            'usuario_nombre',
            'fecha_hora',
            'motivo',
        ]
        read_only_fields = ['id', 'fecha_hora']

    def get_usuario_nombre(self, obj):
        if not obj.usuario:
            return 'Sistema'
        return f"{obj.usuario.first_name} {obj.usuario.last_name}".strip() or obj.usuario.username

    def validate_cantidad(self, value):
        if value <= 0:
            raise serializers.ValidationError("La cantidad de balones debe ser un número entero mayor a 0.")
        return value

    def validate(self, attrs):
        tipo = attrs.get('tipo_movimiento')
        producto = attrs.get('producto')
        cantidad = attrs.get('cantidad', 0)
        estado_balon = attrs.get('estado_balon', MovimientoInventario.EstadoBalon.LLENO)

        # Validación de stock suficiente para salidas de almacén
        if tipo == MovimientoInventario.TipoMovimiento.SALIDA and producto:
            stock_actual = producto.stock_llenos if estado_balon == MovimientoInventario.EstadoBalon.LLENO else producto.stock_vacios
            if cantidad > stock_actual:
                balon_desc = "llenos" if estado_balon == MovimientoInventario.EstadoBalon.LLENO else "vacíos"
                raise serializers.ValidationError(
                    f"Stock insuficiente: se intentó retirar {cantidad} balones {balon_desc}, pero solo hay {stock_actual} disponibles."
                )
        return attrs


class PrestamoSerializer(serializers.ModelSerializer):
    """
    Serializer para el modelo Prestamo.
    Incluye datos enriquecidos del cliente y producto, y cálculo de días de atraso.
    """
    cliente_nombre = serializers.ReadOnlyField(source='cliente.nombre')
    cliente_documento = serializers.ReadOnlyField(source='cliente.documento')
    cliente_telefono = serializers.ReadOnlyField(source='cliente.telefono')
    producto_nombre = serializers.ReadOnlyField(source='producto.nombre')
    producto_marca = serializers.ReadOnlyField(source='producto.marca')
    producto_tipo = serializers.ReadOnlyField(source='producto.tipo_balon')
    repartidor_nombre = serializers.SerializerMethodField()
    dias_atraso = serializers.IntegerField(read_only=True)
    esta_vencido = serializers.BooleanField(read_only=True)

    class Meta:
        model = Prestamo
        fields = [
            'id',
            'cliente',
            'cliente_nombre',
            'cliente_documento',
            'cliente_telefono',
            'producto',
            'producto_nombre',
            'producto_marca',
            'producto_tipo',
            'cantidad',
            'repartidor',
            'repartidor_nombre',
            'producto_devuelto',
            'venta_origen',
            'pedido',
            'es_saldo_inicial',
            'fecha_prestamo',
            'fecha_compromiso_devolucion',
            'estado',
            'fecha_devolucion',
            'dias_atraso',
            'esta_vencido',
        ]
        read_only_fields = [
            'id', 'fecha_prestamo', 'estado', 'fecha_devolucion',
            'producto_devuelto', 'venta_origen', 'pedido', 'es_saldo_inicial',
        ]

    def get_repartidor_nombre(self, obj):
        if not obj.repartidor:
            return 'No asignado'
        return f"{obj.repartidor.first_name} {obj.repartidor.last_name}".strip() or obj.repartidor.username

    def validate_repartidor(self, value):
        # Evita que almacén/chofer figuren como repartidor de un préstamo (§11.3).
        if value and value.rol != User.Rol.REPARTIDOR:
            raise serializers.ValidationError(
                'El responsable del préstamo debe ser un usuario con rol REPARTIDOR.'
            )
        return value

    def validate_cantidad(self, value):
        if value <= 0:
            raise serializers.ValidationError("La cantidad de balones prestados debe ser mayor a 0.")
        return value

    def validate(self, attrs):
        producto = attrs.get('producto')
        cantidad = attrs.get('cantidad', 1)
        # Validar disponibilidad de stock de balones llenos
        if self.instance is None and producto:
            if producto.stock_llenos < cantidad:
                raise serializers.ValidationError(
                    f"No hay suficientes balones llenos de {producto.nombre} en almacén. Disponibles: {producto.stock_llenos}, Solicitados: {cantidad}."
                )
        return attrs


class StockProductoItemSerializer(serializers.Serializer):
    producto_id = serializers.IntegerField()
    nombre = serializers.CharField()
    marca = serializers.CharField()
    tipo_balon = serializers.CharField()
    tamano = serializers.CharField()
    precio_actual = serializers.DecimalField(max_digits=8, decimal_places=2)
    llenos = serializers.IntegerField()
    vacios = serializers.IntegerField()
    prestados = serializers.IntegerField()
    total = serializers.IntegerField()


class StockResumenSerializer(serializers.Serializer):
    totales_globales = serializers.DictField()
    productos = StockProductoItemSerializer(many=True)


class CargaInicialItemSerializer(serializers.Serializer):
    producto = serializers.PrimaryKeyRelatedField(queryset=Producto.objects.all())
    llenos = serializers.IntegerField(min_value=0, required=False, default=0)
    vacios = serializers.IntegerField(min_value=0, required=False, default=0)


class CargaInicialPrestamoSerializer(serializers.Serializer):
    cliente = serializers.PrimaryKeyRelatedField(queryset=Cliente.objects.all())
    producto = serializers.PrimaryKeyRelatedField(queryset=Producto.objects.all())
    cantidad = serializers.IntegerField(min_value=1)
    fecha_prestamo = serializers.DateField(required=False)
    fecha_compromiso_devolucion = serializers.DateField(required=False, allow_null=True)


class CargaInicialDeudaSerializer(serializers.Serializer):
    """Deuda heredada (B-07): se convierte en una Venta FIADA de saldo inicial."""

    cliente = serializers.PrimaryKeyRelatedField(queryset=Cliente.objects.all())
    monto = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0.01'))
    fecha_compromiso_pago = serializers.DateField(required=False, allow_null=True)
    observacion = serializers.CharField(required=False, allow_blank=True, default='')


class CargaInicialSerializer(serializers.Serializer):
    items = CargaInicialItemSerializer(many=True)
    prestamos = CargaInicialPrestamoSerializer(many=True, required=False, default=[])
    deudas = CargaInicialDeudaSerializer(many=True, required=False, default=[])
