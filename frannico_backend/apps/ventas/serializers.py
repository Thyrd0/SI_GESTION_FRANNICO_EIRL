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

    class Meta:
        model = Pago
        fields = [
            'id', 'venta', 'venta_id', 'monto', 'metodo', 'metodo_display',
            'fecha_hora', 'numero_operacion', 'estado_conciliacion',
            'conciliacion_display', 'registrado_por_nombre', 'observacion',
        ]
        read_only_fields = [
            'id', 'fecha_hora', 'estado_conciliacion', 'conciliacion_display',
            'registrado_por_nombre',
        ]

    def get_registrado_por_nombre(self, obj):
        if not obj.registrado_por:
            return 'Sistema'
        return obj.registrado_por.get_full_name() or obj.registrado_por.username


class VentaSerializer(serializers.ModelSerializer):
    cliente_info = ClienteResumenSerializer(source='cliente', read_only=True)
    repartidor_nombre = serializers.SerializerMethodField()
    estado_display = serializers.CharField(source='get_estado_display', read_only=True)
    detalles = DetalleVentaSerializer(many=True, read_only=True)
    pagos = PagoSerializer(many=True, read_only=True)
    total_pagado = serializers.ReadOnlyField()

    class Meta:
        model = Venta
        fields = [
            'id', 'cliente', 'cliente_info', 'repartidor', 'repartidor_nombre', 'pedido',
            'fecha_hora', 'total', 'total_pagado', 'saldo_pendiente', 'estado',
            'estado_display', 'fecha_compromiso_pago', 'observaciones', 'es_saldo_inicial',
            'client_uuid', 'detalles', 'pagos',
        ]
        read_only_fields = fields

    def get_repartidor_nombre(self, obj):
        if not obj.repartidor:
            return 'No asignado'
        return obj.repartidor.get_full_name() or obj.repartidor.username
