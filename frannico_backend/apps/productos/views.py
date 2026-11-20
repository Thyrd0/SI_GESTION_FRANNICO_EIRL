from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from apps.usuarios.permissions import IsAdminOrAlmacen
from .models import Producto, PrecioHistorico
from .serializers import (
    ProductoSerializer,
    PrecioHistoricoSerializer,
    ActualizarPrecioSerializer,
    ActualizacionMasivaPrecioSerializer,
)

class ProductoViewSet(viewsets.ModelViewSet):
    """
    ViewSet CRUD para Producto con endpoint de actualización de precio y guardado histórico.
    """
    queryset = Producto.objects.all().order_by('marca', 'tamano', 'tipo_balon')
    serializer_class = ProductoSerializer

    def get_permissions(self):
        if self.action in (
            'create',
            'update',
            'partial_update',
            'destroy',
            'actualizar_precio',
            'actualizar_precios_masivos',
        ):
            return [IsAdminOrAlmacen()]
        return super().get_permissions()

    def get_queryset(self):
        qs = super().get_queryset()
        marca = self.request.query_params.get('marca')
        tipo = self.request.query_params.get('tipo')
        activo = self.request.query_params.get('activo')
        if marca:
            qs = qs.filter(marca__iexact=marca)
        if tipo:
            qs = qs.filter(tipo_balon__iexact=tipo)
        if activo is not None:
            qs = qs.filter(activo=activo.lower() in ['true', '1'])
        return qs

    @action(detail=True, methods=['post'], url_path='actualizar-precio')
    def actualizar_precio(self, request, pk=None):
        """
        POST /api/productos/{id}/actualizar-precio/
        Actualiza el precio de venta del producto y registra el registro histórico de precio.
        """
        producto = self.get_object()
        serializer = ActualizarPrecioSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        nuevo_precio = serializer.validated_data['nuevo_precio']
        fecha_inicio = serializer.validated_data.get('fecha_inicio')

        producto.actualizar_precio(nuevo_precio=nuevo_precio, fecha_inicio=fecha_inicio)

        return Response(
            {
                'mensaje': f'Precio de {producto.nombre} actualizado exitosamente a S/ {nuevo_precio}.',
                'producto': ProductoSerializer(producto).data
            },
            status=status.HTTP_200_OK
        )

    @action(detail=False, methods=['post'], url_path='actualizar-precios')
    def actualizar_precios_masivos(self, request):
        """
        POST /api/productos/catalogo/actualizar-precios/
        RNF-09: suma un incremento a todos los productos activos que coincidan
        con la marca y/o tamaño indicados, registrando historial por cada uno.
        """
        serializer = ActualizacionMasivaPrecioSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        datos = serializer.validated_data
        productos = Producto.objects.filter(activo=True)
        if datos.get('marca'):
            productos = productos.filter(marca__iexact=datos['marca'])
        if datos.get('tamano'):
            productos = productos.filter(tamano__iexact=datos['tamano'])

        actualizados = []
        for producto in productos:
            producto.actualizar_precio(
                nuevo_precio=producto.precio_actual + datos['incremento'],
                fecha_inicio=datos.get('fecha_inicio'),
            )
            actualizados.append(ProductoSerializer(producto).data)

        return Response(
            {
                'mensaje': f'{len(actualizados)} producto(s) actualizado(s).',
                'productos': actualizados,
            },
            status=status.HTTP_200_OK,
        )


class PrecioHistoricoViewSet(viewsets.ReadOnlyModelViewSet):
    """
    ViewSet de sólo lectura para consultar el histórico de precios por producto.
    """
    queryset = PrecioHistorico.objects.select_related('producto').all().order_by('-fecha_inicio')
    serializer_class = PrecioHistoricoSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        producto_id = self.request.query_params.get('producto')
        if producto_id:
            qs = qs.filter(producto_id=producto_id)
        return qs
