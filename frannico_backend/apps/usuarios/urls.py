from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AuditoriaViewSet,
    CambiarPasswordView,
    LoginView,
    LogoutView,
    MeView,
    PermisosView,
    RefreshView,
    RepartidorViewSet,
    UsuarioAdminViewSet,
)

router = DefaultRouter()
router.register('repartidores', RepartidorViewSet, basename='repartidor')
router.register('usuarios', UsuarioAdminViewSet, basename='usuario-admin')
router.register('auditoria', AuditoriaViewSet, basename='auditoria')

urlpatterns = [
    path('', include(router.urls)),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('refresh/', RefreshView.as_view(), name='auth-refresh'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('me/', MeView.as_view(), name='auth-me'),
    path('cambiar-password/', CambiarPasswordView.as_view(), name='auth-cambiar-password'),
    path('permisos/', PermisosView.as_view(), name='auth-permisos'),
]
