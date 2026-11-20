from rest_framework import serializers
from .models import Cliente


class ClienteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Cliente
        fields = [
            'id',
            'nombre',
            'documento',
            'telefono',
            'direccion_referencia',
            'activo',
            'creado_el',
        ]
        read_only_fields = ['id', 'creado_el']

    def validate_documento(self, value):
        return value.strip().upper()
