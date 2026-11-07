from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import MovimientoInventarioViewSet, PrestamoViewSet, StockAPIView

router = DefaultRouter()
router.register(r'movimientos', MovimientoInventarioViewSet, basename='movimiento')
router.register(r'prestamos', PrestamoViewSet, basename='prestamo')

urlpatterns = [
    # Endpoint personalizado para el resumen de stock por producto y globales
    path('stock/', StockAPIView.as_view(), name='inventario-stock'),
    path('', include(router.urls)),
]
