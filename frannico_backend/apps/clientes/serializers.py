from rest_framework import serializers
from .models import Cliente


class ClienteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Cliente
        fields = [
            'id',
            'nombre',
            'tipo',
            'documento',
            'telefono',
            'direccion_referencia',
            'activo',
            'creado_el',
        ]
        read_only_fields = ['id', 'creado_el']

    def validate_documento(self, value):
        return value.strip().upper() if value else None

    def validate(self, attrs):
        tipo = attrs.get('tipo', Cliente.TipoCliente.IDENTIFICADO)
        direccion = (attrs.get('direccion_referencia') or '').strip()
        documento = attrs.get('documento')
        telefono = (attrs.get('telefono') or '').strip()
        if tipo == Cliente.TipoCliente.CASUAL:
            if not direccion:
                raise serializers.ValidationError({'direccion_referencia': 'El cliente casual se identifica por su dirección.'})
            attrs['documento'] = None
        elif not documento and not telefono:
            raise serializers.ValidationError(
                'Un cliente identificado necesita DNI/RUC o nombre y teléfono (RN-15).'
            )
        return attrs
