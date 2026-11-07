from rest_framework import viewsets, status
from rest_framework.views import APIView
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.utils import timezone
from .models import MovimientoInventario, Prestamo
from .serializers import (
    MovimientoInventarioSerializer,
    PrestamoSerializer,
    StockResumenSerializer
)
from apps.productos.models import Producto

class MovimientoInventarioViewSet(viewsets.ModelViewSet):
    """
    ViewSet CRUD para Movimientos de Inventario.
    
    Asegura la atomicidad de las operaciones mediante transaction.atomic().
    """
    queryset = MovimientoInventario.objects.select_related('producto', 'usuario').all().order_by('-fecha_hora')
    serializer_class = MovimientoInventarioSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        producto_id = self.request.query_params.get('producto')
        tipo = self.request.query_params.get('tipo')
        estado_balon = self.request.query_params.get('estado')
        if producto_id:
            qs = qs.filter(producto_id=producto_id)
        if tipo:
            qs = qs.filter(tipo_movimiento=tipo)
        if estado_balon:
            qs = qs.filter(estado_balon=estado_balon)
        return qs

    def perform_create(self, serializer):
        # Asigna el usuario autenticado automáticamente si está logueado
        usuario = self.request.user if self.request.user.is_authenticated else None
        with transaction.atomic():
            serializer.save(usuario=usuario)


class PrestamoViewSet(viewsets.ModelViewSet):
    """
    ViewSet para la gestión de préstamos de balones a clientes.
    
    Reglas de Negocio:
    - Al registrar un nuevo préstamo: genera automáticamente un MovimientoInventario tipo PRESTAMO
      que descuenta el balón lleno, y asigna fecha compromiso +7 días si no se especificó.
    - Acción devolver: POST /api/inventario/prestamos/{id}/devolver/
      Genera automáticamente un MovimientoInventario tipo DEVOLUCION (que suma al stock de vacíos)
      y cambia el estado a DEVUELTO.
    """
    queryset = Prestamo.objects.select_related('cliente', 'producto', 'repartidor').all().order_by('-fecha_prestamo')
    serializer_class = PrestamoSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        estado = self.request.query_params.get('estado')
        cliente_id = self.request.query_params.get('cliente')
        producto_id = self.request.query_params.get('producto')
        repartidor_id = self.request.query_params.get('repartidor')
        vencidos = self.request.query_params.get('vencidos')

        if estado:
            qs = qs.filter(estado=estado.upper())
        if cliente_id:
            qs = qs.filter(cliente_id=cliente_id)
        if producto_id:
            qs = qs.filter(producto_id=producto_id)
        if repartidor_id:
            qs = qs.filter(repartidor_id=repartidor_id)
        if vencidos in ['true', '1']:
            hoy = timezone.now().date()
            qs = qs.filter(estado='ACTIVO', fecha_compromiso_devolucion__lt=hoy)
        return qs

    def perform_create(self, serializer):
        repartidor = self.request.user if self.request.user.is_authenticated else None
        # La creación ya incluye transaction.atomic() y el movimiento de descuento en Prestamo.save()
        serializer.save(repartidor=repartidor)

    @action(detail=True, methods=['post'], url_path='devolver')
    def devolver(self, request, pk=None):
        """
        POST /api/inventario/prestamos/{id}/devolver/
        Registra la devolución de los balones prestados:
        - Cambia el estado del préstamo a DEVUELTO.
        - Genera un MovimientoInventario tipo DEVOLUCION (aumenta vacíos).
        """
        prestamo = self.get_object()

        if prestamo.estado == Prestamo.EstadoPrestamo.DEVUELTO:
            return Response(
                {
                    'error': f'El préstamo #{prestamo.id} ya fue devuelto con fecha {prestamo.fecha_devolucion}.'
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        usuario = request.user if request.user.is_authenticated else None
        try:
            movimiento = prestamo.registrar_devolucion(usuario=usuario)
            return Response(
                {
                    'mensaje': f'Devolución registrada exitosamente. {prestamo.cantidad} balones vacíos ingresados al almacén.',
                    'prestamo': PrestamoSerializer(prestamo).data,
                    'movimiento_id': movimiento.id,
                    'stock_actual_vacios': prestamo.producto.stock_vacios
                },
                status=status.HTTP_200_OK
            )
        except Exception as e:
            return Response(
                {'error': str(e)},
                status=status.HTTP_400_BAD_REQUEST
            )


class StockAPIView(APIView):
    """
    GET /api/inventario/stock/
    
    Devuelve un resumen consolidado del inventario de balones:
    - Agrupado por producto: Marca, Tipo, Tamaño, Precio, Llenos, Vacíos y Prestados.
    - Totales globales: Total Llenos, Total Vacíos, Total Prestados y Gran Total.
    """
    def get(self, request, *args, **kwargs):
        productos = Producto.objects.filter(activo=True).order_by('marca', 'tamano', 'tipo_balon')
        
        items = []
        total_llenos = 0
        total_vacios = 0
        total_prestados = 0

        for prod in productos:
            llenos = prod.stock_llenos
            vacios = prod.stock_vacios
            prestados = prod.stock_prestados
            total_producto = llenos + vacios + prestados

            total_llenos += llenos
            total_vacios += vacios
            total_prestados += prestados

            items.append({
                'producto_id': prod.id,
                'nombre': prod.nombre,
                'marca': prod.marca,
                'tipo_balon': prod.tipo_balon,
                'tamano': prod.tamano,
                'precio_actual': prod.precio_actual,
                'llenos': llenos,
                'vacios': vacios,
                'prestados': prestados,
                'total': total_producto,
            })

        data = {
            'totales_globales': {
                'total_llenos': total_llenos,
                'total_vacios': total_vacios,
                'total_prestados': total_prestados,
                'gran_total': total_llenos + total_vacios + total_prestados,
            },
            'productos': items,
        }

        serializer = StockResumenSerializer(data)
        return Response(serializer.data, status=status.HTTP_200_OK)
