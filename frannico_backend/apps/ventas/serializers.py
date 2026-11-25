from decimal import Decimal

from rest_framework import serializers

from apps.clientes.models import Cliente

from .models import DetalleVenta, Pago, Venta


class ClienteResumenSerializer(serializers.ModelSerializer):
    class Meta:
        model = Cliente
        fields = ['id', 'nombre', 'documento', 'telefono', 'direccion_referencia', 'tipo']


class DetalleVentaSerializer(serializers.ModelSerializer):
    producto_nombre = serializers.ReadOnlyField(source='producto.nombre')
    subtotal = serializers.ReadOnlyField()

    class Meta:
        model = DetalleVenta
        fields = [
            'id', 'producto', 'producto_nombre', 'cantidad', 'precio_unitario',
            'vacios_recibidos', 'subtotal',
        ]


class PagoSerializer(serializers.ModelSerializer):
    venta_id = serializers.ReadOnlyField()
    metodo_display = serializers.CharField(source='get_metodo_display', read_only=True)
    conciliacion_display = serializers.CharField(source='get_estado_conciliacion_display', read_only=True)
    registrado_por_nombre = serializers.SerializerMethodField()
    conciliado_por_nombre = serializers.SerializerMethodField()

    class Meta:
        model = Pago
        fields = [
            'id', 'venta', 'venta_id', 'monto', 'metodo', 'metodo_display',
            'fecha_hora', 'numero_operacion', 'estado_conciliacion',
            'conciliacion_display', 'registrado_por_nombre', 'fecha_conciliacion',
            'conciliado_por', 'conciliado_por_nombre', 'observacion', 'client_uuid',
        ]
        read_only_fields = [
            'id', 'fecha_hora', 'estado_conciliacion', 'conciliacion_display',
            'registrado_por_nombre', 'fecha_conciliacion', 'conciliado_por',
            'conciliado_por_nombre', 'client_uuid',
        ]

    def get_registrado_por_nombre(self, obj):
        if not obj.registrado_por:
            return 'Sistema'
        return obj.registrado_por.get_full_name() or obj.registrado_por.username

    def get_conciliado_por_nombre(self, obj):
        if not obj.conciliado_por:
            return ''
        return obj.conciliado_por.get_full_name() or obj.conciliado_por.username


class RegistrarPagoSerializer(serializers.Serializer):
    """Payload de ``POST /api/ventas/{id}/pagos/`` (RF-VEN-03).

    - Efectivo/Yape: ``monto`` obligatorio y positivo.
    - FISE: ``vales`` (cantidad de vales de S/ 20.00) y sin ``monto``.
    - ``client_uuid``: llave de idempotencia generada al abrir el modal de cobro.
    La validación contra el saldo real se hace en el servicio, con la venta
    bloqueada con ``select_for_update``.
    """

    metodo = serializers.ChoiceField(choices=Pago.Metodo.choices)
    monto = serializers.DecimalField(
        max_digits=10,
        decimal_places=2,
        required=False,
        min_value=Decimal('0.01'),
        error_messages={'min_value': 'El monto del pago debe ser mayor a cero.'},
    )
    vales = serializers.IntegerField(
        required=False,
        default=0,
        min_value=0,
        error_messages={'min_value': 'La cantidad de vales no puede ser negativa.'},
    )
    numero_operacion = serializers.CharField(required=False, allow_blank=True, allow_null=True)
    observacion = serializers.CharField(required=False, allow_blank=True, default='')
    client_uuid = serializers.CharField(
        required=False, allow_blank=True, allow_null=True, max_length=64
    )

    def validate(self, attrs):
        metodo = attrs['metodo']
        if metodo == Pago.Metodo.FISE:
            if attrs.get('vales', 0) < 1:
                raise serializers.ValidationError({'vales': 'Indica al menos un vale FISE.'})
            if attrs.get('monto') is not None:
                raise serializers.ValidationError(
                    {'monto': 'Para FISE indica la cantidad de vales, no un monto.'}
                )
        else:
            if attrs.get('vales', 0):
                raise serializers.ValidationError({'vales': 'Los vales solo aplican al método FISE.'})
            if attrs.get('monto') is None:
                raise serializers.ValidationError({'monto': 'El monto del pago es obligatorio.'})
        return attrs


class VentaSerializer(serializers.ModelSerializer):
    cliente_info = ClienteResumenSerializer(source='cliente', read_only=True)
    repartidor_nombre = serializers.SerializerMethodField()
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)
    detalles = DetalleVentaSerializer(many=True, read_only=True)
    pagos = PagoSerializer(many=True, read_only=True)
    total_pagado = serializers.ReadOnlyField()
    fecha_limite_pago = serializers.DateField(read_only=True)
    dias_atraso = serializers.IntegerField(read_only=True)
    esta_vencida = serializers.BooleanField(read_only=True)

    class Meta:
        model = Venta
        fields = [
            'id', 'cliente', 'cliente_info', 'repartidor', 'repartidor_nombre', 'pedido',
            'fecha_hora', 'total', 'total_pagado', 'saldo_pendiente', 'estado',
            'estado_display', 'fecha_compromiso_pago', 'fecha_limite_pago', 'dias_atraso',
            'esta_vencida', 'observaciones', 'es_saldo_inicial', 'client_uuid',
            'detalles', 'pagos',
        ]
        read_only_fields = fields

    def get_repartidor_nombre(self, obj):
        if not obj.repartidor:
            return 'No asignado'
        return obj.repartidor.get_full_name() or obj.repartidor.username
