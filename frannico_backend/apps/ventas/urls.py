from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import PagoViewSet, RegistrarPagoAPIView, VentaViewSet

router = DefaultRouter()
router.register('ventas', VentaViewSet, basename='venta')
router.register('pagos', PagoViewSet, basename='pago')

urlpatterns = [
    # Alias exacto solicitado por la interfaz: POST /api/ventas/{id}/pagos/.
    # La ruta equivalente del router es /api/ventas/ventas/{id}/pagos/.
    path('<int:pk>/pagos/', RegistrarPagoAPIView.as_view(), name='venta-pagos'),
] + router.urls
