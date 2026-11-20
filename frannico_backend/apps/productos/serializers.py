from decimal import Decimal

from rest_framework import serializers
from .models import Producto, PrecioHistorico

class PrecioHistoricoSerializer(serializers.ModelSerializer):
    producto_nombre = serializers.ReadOnlyField(source='producto.nombre')

    class Meta:
        model = PrecioHistorico
        fields = [
            'id',
            'producto',
            'producto_nombre',
            'precio',
            'fecha_inicio',
            'fecha_fin',
            'creado_el',
        ]
        read_only_fields = ['id', 'creado_el']


class ProductoSerializer(serializers.ModelSerializer):
    """
    Serializer de Producto:
    Expone los atributos básicos del catálogo y las propiedades calculadas dinámicamente
    de stock (llenos, vacíos, prestados y total de envases físicos).
    """
    stock_llenos = serializers.IntegerField(read_only=True)
    stock_vacios = serializers.IntegerField(read_only=True)
    stock_prestados = serializers.IntegerField(read_only=True)
    stock_total = serializers.IntegerField(read_only=True)
    tipo_balon_display = serializers.CharField(source='get_tipo_balon_display', read_only=True)

    class Meta:
        model = Producto
        fields = [
            'id',
            'nombre',
            'tipo_balon',
            'tipo_balon_display',
            'marca',
            'tamano',
            'precio_actual',
            'activo',
            'stock_llenos',
            'stock_vacios',
            'stock_prestados',
            'stock_total',
            'creado_el',
            'actualizado_el',
        ]
        read_only_fields = ['id', 'creado_el', 'actualizado_el']


class ActualizarPrecioSerializer(serializers.Serializer):
    """
    Serializer para el endpoint de actualización de precio vigente con registro histórico.
    """
    nuevo_precio = serializers.DecimalField(max_digits=8, decimal_places=2, min_value=Decimal('0.01'))
    fecha_inicio = serializers.DateField(required=False, allow_null=True)


class ActualizacionMasivaPrecioSerializer(serializers.Serializer):
    """RNF-09: actualización simple de precios por criterio (marca/tamaño)."""

    incremento = serializers.DecimalField(max_digits=8, decimal_places=2, min_value=Decimal('0.01'))
    marca = serializers.CharField(max_length=50, required=False, allow_blank=True)
    tamano = serializers.CharField(max_length=20, required=False, allow_blank=True)
    fecha_inicio = serializers.DateField(required=False, allow_null=True)

    def validate(self, attrs):
        if not attrs.get('marca') and not attrs.get('tamano'):
            raise serializers.ValidationError('Indica al menos una marca o un tamaño para la actualización masiva.')
        return attrs
