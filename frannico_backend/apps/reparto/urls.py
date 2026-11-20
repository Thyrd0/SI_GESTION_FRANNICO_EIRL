from rest_framework.routers import DefaultRouter

from .views import CierreCajaViewSet, PedidoViewSet, ZonaViewSet

router = DefaultRouter()
router.register('zonas', ZonaViewSet, basename='zona')
router.register('pedidos', PedidoViewSet, basename='pedido')
router.register('cierres', CierreCajaViewSet, basename='cierre')

urlpatterns = router.urls
