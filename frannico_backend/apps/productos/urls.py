from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import ProductoViewSet, PrecioHistoricoViewSet

router = DefaultRouter()
router.register(r'catalogo', ProductoViewSet, basename='producto')
router.register(r'precios-historicos', PrecioHistoricoViewSet, basename='precio-historico')

urlpatterns = [
    path('', include(router.urls)),
]
