from rest_framework import serializers

from apps.clientes.models import Cliente
from apps.usuarios.models import User

from .models import CierreCaja, Pedido, PedidoDetalle, Zona


class ZonaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Zona
        fields = ['id', 'nombre', 'direccion_referencia', 'activo']


class PedidoDetalleSerializer(serializers.ModelSerializer):
    producto_nombre = serializers.ReadOnlyField(source='producto.nombre')

    class Meta:
        model = PedidoDetalle
        fields = ['id', 'producto', 'producto_nombre', 'cantidad', 'precio_unitario']
        read_only_fields = ['id', 'precio_unitario']

    def validate_cantidad(self, value):
        if value < 1:
            raise serializers.ValidationError('La cantidad debe ser mayor a 0.')
        return value


class PedidoSerializer(serializers.ModelSerializer):
    cliente_nombre = serializers.SerializerMethodField()
    zona_nombre = serializers.SerializerMethodField()
    repartidor_nombre = serializers.SerializerMethodField()
    total = serializers.ReadOnlyField()
    detalles = PedidoDetalleSerializer(many=True)

    class Meta:
        model = Pedido
        fields = [
            'id', 'cliente', 'cliente_nombre', 'zona', 'zona_nombre', 'direccion',
            'referencia', 'repartidor', 'repartidor_nombre', 'fecha', 'estado',
            'motivo_no_entrega', 'entregado_el', 'venta', 'total', 'detalles',
        ]
        read_only_fields = [
            'id', 'estado', 'motivo_no_entrega', 'entregado_el', 'venta', 'total',
        ]

    def get_repartidor_nombre(self, obj):
        if not obj.repartidor:
            return 'Sin asignar'
        return obj.repartidor.get_full_name() or obj.repartidor.username

    def get_cliente_nombre(self, obj):
        return obj.cliente.nombre if obj.cliente_id else 'Cliente ocasional'

    def get_zona_nombre(self, obj):
        return obj.zona.nombre if obj.zona_id else 'Sin zona'

    def validate(self, attrs):
        if not (attrs.get('direccion') or '').strip():
            raise serializers.ValidationError({'direccion': 'La dirección de entrega es obligatoria.'})
        if not attrs.get('detalles'):
            raise serializers.ValidationError({'detalles': 'El pedido debe tener al menos un producto.'})
        repartidor = attrs.get('repartidor')
        if repartidor and repartidor.rol != User.Rol.REPARTIDOR:
            raise serializers.ValidationError({'repartidor': 'El asignado debe tener rol REPARTIDOR.'})
        cliente = attrs.get('cliente')
        if cliente and not Cliente.objects.filter(pk=cliente.pk, activo=True).exists():
            raise serializers.ValidationError({'cliente': 'El cliente está inactivo.'})
        return attrs

    @staticmethod
    def _precio(producto):
        return producto.precio_actual

    def create(self, validated_data):
        detalles = validated_data.pop('detalles')
        validated_data['registrado_por'] = self.context['request'].user
        pedido = Pedido.objects.create(**validated_data)
        for detalle in detalles:
            PedidoDetalle.objects.create(
                pedido=pedido,
                producto=detalle['producto'],
                cantidad=detalle['cantidad'],
                precio_unitario=self._precio(detalle['producto']),
            )
        return pedido


class CierreCajaSerializer(serializers.ModelSerializer):
    repartidor_nombre = serializers.SerializerMethodField()
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)

    class Meta:
        model = CierreCaja
        fields = [
            'id', 'repartidor', 'repartidor_nombre', 'fecha', 'total_ventas',
            'total_efectivo', 'total_yape', 'total_fise_pendiente', 'total_fiado',
            'efectivo_entregado', 'diferencia', 'estado', 'estado_display',
            'conciliado_por', 'fecha_conciliacion', 'observaciones',
        ]
        read_only_fields = fields

    def get_repartidor_nombre(self, obj):
        return obj.repartidor.get_full_name() or obj.repartidor.username
