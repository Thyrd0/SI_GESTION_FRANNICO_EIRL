from decimal import Decimal

from rest_framework import serializers

from apps.clientes.models import Cliente
from apps.usuarios.models import User

from .models import CierreCaja, Pedido, PedidoDetalle, Zona


class ZonaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Zona
        fields = ['id', 'nombre', 'direccion_referencia', 'activo']


class RegistrarEntregaSerializer(serializers.Serializer):
    """Payload de ``POST /reparto/pedidos/{id}/entregar/``.

    RN-04/RN-06: efectivo, yape y vales son importes cobrados al cliente.
    Un valor negativo falsearía el cuadre del cierre, por eso ``min_value=0``.
    """

    vacio = serializers.BooleanField(
        error_messages={'required': 'Indica si recogiste el vacío.'},
    )
    efectivo = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        default=Decimal('0.00'),
        min_value=Decimal('0.00'),
        error_messages={'min_value': 'El efectivo no puede ser negativo.'},
    )
    yape = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        default=Decimal('0.00'),
        min_value=Decimal('0.00'),
        error_messages={'min_value': 'El monto Yape no puede ser negativo.'},
    )
    vales = serializers.IntegerField(
        required=False,
        default=0,
        min_value=0,
        error_messages={'min_value': 'La cantidad de vales no puede ser negativa.'},
    )
    numero_operacion = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    observacion = serializers.CharField(required=False, allow_blank=True, default='')
    client_uuid = serializers.CharField(required=False, allow_blank=True, allow_null=True)


class RegistrarCierreSerializer(serializers.Serializer):
    """Payload de ``POST /reparto/cierres/``.

    RN-20: el efectivo rendido no puede ser negativo; de lo contrario la
    diferencia contra lo cobrado dejaría de reflejar un faltante real.
    """

    fecha = serializers.DateField(required=False, allow_null=True)
    efectivo_entregado = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        allow_null=True,
        min_value=Decimal('0.00'),
        error_messages={'min_value': 'El efectivo entregado no puede ser negativo.'},
    )
    observaciones = serializers.CharField(required=False, allow_blank=True, default='')


class ConciliarCierreSerializer(serializers.Serializer):
    efectivo_entregado = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        min_value=Decimal('0.00'),
        error_messages={'min_value': 'El efectivo recibido no puede ser negativo.'},
    )
    observaciones = serializers.CharField(required=False, allow_blank=True, default='')


class CierreCajaFiltrosSerializer(serializers.Serializer):
    fecha = serializers.DateField(required=False)
    repartidor = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.filter(rol=User.Rol.REPARTIDOR),
        required=False,
    )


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
        usuario = self.context['request'].user
        if (
            getattr(usuario, 'rol', None) == User.Rol.REPARTIDOR
            and repartidor
            and repartidor.pk != usuario.pk
        ):
            raise serializers.ValidationError(
                {'repartidor': 'Un pedido de campo no puede asignarse a otro repartidor.'}
            )
        cliente = attrs.get('cliente')
        if cliente and not Cliente.objects.filter(pk=cliente.pk, activo=True).exists():
            raise serializers.ValidationError({'cliente': 'El cliente está inactivo.'})
        return attrs

    @staticmethod
    def _precio(producto):
        return producto.precio_actual

    def create(self, validated_data):
        detalles = validated_data.pop('detalles')
        usuario = self.context['request'].user
        # Un pedido "al paso" nace en la ruta de quien lo registra; si quedara
        # sin repartidor no aparecería en su ruta ni podría entregarlo.
        if getattr(usuario, 'rol', None) == User.Rol.REPARTIDOR:
            validated_data['repartidor'] = usuario
        validated_data['registrado_por'] = usuario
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
