from django.conf import settings
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework import viewsets

from .models import User
from .permissions import PuedeAsignarPedido
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .serializers import UsuarioSerializer


def _set_cookie(response, name, value, max_age):
    response.set_cookie(
        name,
        value,
        max_age=max_age,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
        path='/',
    )


def set_auth_cookies(response, access, refresh=None):
    _set_cookie(response, settings.AUTH_COOKIE_ACCESS, access, settings.AUTH_COOKIE_ACCESS_MAX_AGE)
    if refresh:
        _set_cookie(response, settings.AUTH_COOKIE_REFRESH, refresh, settings.AUTH_COOKIE_REFRESH_MAX_AGE)


def clear_auth_cookies(response):
    response.delete_cookie(settings.AUTH_COOKIE_ACCESS, path='/', samesite=settings.AUTH_COOKIE_SAMESITE)
    response.delete_cookie(settings.AUTH_COOKIE_REFRESH, path='/', samesite=settings.AUTH_COOKIE_SAMESITE)


class LoginView(TokenObtainPairView):
    """POST /api/auth/login/ — devuelve la sesión en cookies httpOnly."""

    permission_classes = (AllowAny,)

    def post(self, request, *args, **kwargs):
        response = super().post(request, *args, **kwargs)
        if response.status_code == status.HTTP_200_OK:
            tokens = dict(response.data)
            set_auth_cookies(response, tokens['access'], tokens.get('refresh'))
            response.data = {'mensaje': 'Sesión iniciada correctamente.'}
        return response


class RefreshView(TokenRefreshView):
    """POST /api/auth/refresh/ — rota el refresh token desde la cookie."""

    permission_classes = (AllowAny,)

    def post(self, request, *args, **kwargs):
        data = request.data.copy()
        refresh = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH) or data.get('refresh')
        if not refresh:
            return Response(
                {'detail': 'No hay una sesión activa para renovar.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        data['refresh'] = refresh

        serializer = self.get_serializer(data=data)
        try:
            serializer.is_valid(raise_exception=True)
        except TokenError as exc:
            raise InvalidToken(exc.args[0])

        response = Response({'mensaje': 'Sesión renovada correctamente.'}, status=status.HTTP_200_OK)
        set_auth_cookies(
            response,
            serializer.validated_data['access'],
            serializer.validated_data.get('refresh'),
        )
        return response


class LogoutView(APIView):
    """POST /api/auth/logout/ — limpia las cookies y blacklistea el refresh."""

    permission_classes = (AllowAny,)

    def post(self, request, *args, **kwargs):
        refresh = request.COOKIES.get(settings.AUTH_COOKIE_REFRESH)
        if refresh:
            try:
                from rest_framework_simplejwt.tokens import RefreshToken

                RefreshToken(refresh).blacklist()
            except TokenError:
                pass

        response = Response({'mensaje': 'Sesión cerrada.'}, status=status.HTTP_200_OK)
        clear_auth_cookies(response)
        return response


class MeView(APIView):
    """GET /api/auth/me/ — usuario autenticado y su rol."""

    permission_classes = (IsAuthenticated,)

    def get(self, request, *args, **kwargs):
        return Response(UsuarioSerializer(request.user).data, status=status.HTTP_200_OK)


class RepartidorViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /api/auth/repartidores/ — catálogo para asignar pedidos (RF-REP-02)."""

    serializer_class = UsuarioSerializer
    permission_classes = (PuedeAsignarPedido,)

    def get_queryset(self):
        return User.objects.filter(rol=User.Rol.REPARTIDOR, is_active=True).order_by('first_name', 'username')
