from rest_framework.routers import DefaultRouter

from .views import PagoViewSet, VentaViewSet

router = DefaultRouter()
router.register('ventas', VentaViewSet, basename='venta')
router.register('pagos', PagoViewSet, basename='pago')

urlpatterns = router.urls
