from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import LoginView, RefreshView, LogoutView, MeView, RepartidorViewSet

router = DefaultRouter()
router.register('repartidores', RepartidorViewSet, basename='repartidor')

urlpatterns = [
    path('', include(router.urls)),
    path('login/', LoginView.as_view(), name='auth-login'),
    path('refresh/', RefreshView.as_view(), name='auth-refresh'),
    path('logout/', LogoutView.as_view(), name='auth-logout'),
    path('me/', MeView.as_view(), name='auth-me'),
]
