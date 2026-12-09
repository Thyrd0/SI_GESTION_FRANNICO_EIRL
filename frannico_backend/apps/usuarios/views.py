import secrets

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils.dateparse import parse_date
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.exceptions import InvalidToken, TokenError
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken, OutstandingToken
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from .models import RegistroAuditoria, User
from .permissions import MATRIZ_PERMISOS, PuedeAsignarPedido, IsAdmin
from .serializers import (
    AuditoriaSerializer,
    CambiarPasswordSerializer,
    UsuarioAdminSerializer,
    UsuarioCreateSerializer,
    UsuarioSerializer,
)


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


def _registrar_auditoria(*, actor, accion, objetivo=None, detalle=''):
    """Guarda metadatos de la acción; nunca contraseñas ni tokens."""

    return RegistroAuditoria.objects.create(
        usuario=actor if getattr(actor, 'is_authenticated', False) else None,
        accion=accion,
        objetivo=objetivo,
        objetivo_username=objetivo.username if objetivo else '',
        detalle=detalle,
    )


def _es_ultimo_admin(user):
    if user.rol != User.Rol.ADMIN or not user.is_active:
        return False
    return not (
        User.objects.filter(rol=User.Rol.ADMIN, is_active=True)
        .exclude(pk=user.pk)
        .exists()
    )


def _blacklist_refresh_tokens(user):
    """Invalida las sesiones renovables del usuario tras un cambio sensible."""

    for token in OutstandingToken.objects.filter(user=user):
        BlacklistedToken.objects.get_or_create(token=token)


def _generar_password_temporal(longitud=14):
    """Contraseña aleatoria legible que cumple los validadores configurados."""

    # Sin 0/O, 1/l/I: se entrega en mano y se copia sin confusiones.
    alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
    while True:
        candidate = ''.join(secrets.choice(alphabet) for _ in range(longitud))
        if (
            any(char.islower() for char in candidate)
            and any(char.isupper() for char in candidate)
            and any(char.isdigit() for char in candidate)
        ):
            return candidate


def _fecha_param(value):
    """Convierte ``YYYY-MM-DD`` en fecha; un valor inválido se ignora."""
    try:
        return parse_date(value) if value else None
    except ValueError:
        return None


class UsuariosPagination(PageNumberPagination):
    page_size = 50
    page_size_query_param = 'page_size'
    max_page_size = 200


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


class CambiarPasswordView(APIView):
    """POST /api/auth/cambiar-password/ — cambio propio de contraseña."""

    permission_classes = (IsAuthenticated,)

    def post(self, request, *args, **kwargs):
        serializer = CambiarPasswordSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)

        user = request.user
        with transaction.atomic():
            user.set_password(serializer.validated_data['password_nueva'])
            user.debe_cambiar_password = False
            user.save(update_fields=['password', 'debe_cambiar_password'])
            _registrar_auditoria(
                actor=user,
                accion=RegistroAuditoria.Accion.CAMBIAR_PASSWORD,
                objetivo=user,
                detalle='El usuario actualizó su propia contraseña.',
            )

        return Response(
            {'mensaje': 'Contraseña actualizada correctamente.'},
            status=status.HTTP_200_OK,
        )


class RepartidorViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /api/auth/repartidores/ — catálogo para asignar pedidos (RF-REP-02)."""

    serializer_class = UsuarioSerializer
    permission_classes = (PuedeAsignarPedido,)

    def get_queryset(self):
        return User.objects.filter(rol=User.Rol.REPARTIDOR, is_active=True).order_by('first_name', 'username')


class UsuarioAdminViewSet(viewsets.ModelViewSet):
    """Administración de usuarios y roles (solo ADMIN).

    No permite DELETE: las cuentas se desactivan para conservar la trazabilidad
    de ventas, movimientos y cierres que las referencian.
    """

    permission_classes = (IsAdmin,)
    pagination_class = UsuariosPagination
    http_method_names = ['get', 'post', 'patch', 'head', 'options']

    def get_queryset(self):
        queryset = User.objects.all().order_by('first_name', 'last_name', 'username')
        query = self.request.query_params.get('q')
        if query:
            queryset = queryset.filter(
                Q(username__icontains=query)
                | Q(first_name__icontains=query)
                | Q(last_name__icontains=query)
                | Q(email__icontains=query)
                | Q(telefono__icontains=query)
            )

        rol = self.request.query_params.get('rol')
        if rol in User.Rol.values:
            queryset = queryset.filter(rol=rol)

        activo = self.request.query_params.get('activo')
        if activo is not None and activo != '':
            queryset = queryset.filter(is_active=activo.lower() in ('true', '1'))

        pendiente = self.request.query_params.get('debe_cambiar_password')
        if pendiente is not None and pendiente != '':
            queryset = queryset.filter(debe_cambiar_password=pendiente.lower() in ('true', '1'))

        return queryset

    def get_serializer_class(self):
        if self.action == 'create':
            return UsuarioCreateSerializer
        return UsuarioAdminSerializer

    def perform_create(self, serializer):
        with transaction.atomic():
            user = serializer.save()
            _registrar_auditoria(
                actor=self.request.user,
                accion=RegistroAuditoria.Accion.CREAR_USUARIO,
                objetivo=user,
                detalle=(
                    f'Usuario {user.username} creado con rol {user.get_rol_display()}; '
                    'contraseña temporal pendiente de cambio.'
                ),
            )

    def perform_update(self, serializer):
        instance = serializer.instance
        rol_anterior = instance.rol
        nuevo_rol = serializer.validated_data.get('rol', rol_anterior)

        if (
            instance.rol == User.Rol.ADMIN
            and nuevo_rol != User.Rol.ADMIN
            and _es_ultimo_admin(instance)
        ):
            raise ValidationError(
                {'rol': 'No puedes quitar el rol ADMIN al último administrador activo.'}
            )

        cambios = []
        etiquetas = {
            'first_name': 'nombres',
            'last_name': 'apellidos',
            'email': 'correo',
            'telefono': 'teléfono',
            'rol': 'rol',
        }
        for field, label in etiquetas.items():
            if field in serializer.validated_data:
                anterior = getattr(instance, field)
                nuevo = serializer.validated_data[field]
                if anterior != nuevo:
                    cambios.append(label)

        with transaction.atomic():
            user = serializer.save()
            if user.rol != rol_anterior:
                _registrar_auditoria(
                    actor=self.request.user,
                    accion=RegistroAuditoria.Accion.CAMBIAR_ROL,
                    objetivo=user,
                    detalle=(
                        f'Rol cambiado de {dict(User.Rol.choices)[rol_anterior]} '
                        f'a {user.get_rol_display()}.'
                    ),
                )
            else:
                detalle = (
                    f'Datos actualizados: {", ".join(cambios)}.'
                    if cambios
                    else 'Se guardó el formulario sin cambios de datos.'
                )
                _registrar_auditoria(
                    actor=self.request.user,
                    accion=RegistroAuditoria.Accion.EDITAR_USUARIO,
                    objetivo=user,
                    detalle=detalle,
                )

    @action(detail=True, methods=['post'])
    def activar(self, request, pk=None):
        user = self.get_object()
        if user.is_active:
            return Response(
                {'detail': 'El usuario ya está activo.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            user.is_active = True
            user.save(update_fields=['is_active'])
            _registrar_auditoria(
                actor=request.user,
                accion=RegistroAuditoria.Accion.ACTIVAR_USUARIO,
                objetivo=user,
                detalle=f'Usuario {user.username} activado.',
            )
        return Response(UsuarioAdminSerializer(user).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def desactivar(self, request, pk=None):
        user = self.get_object()

        if user.pk == request.user.pk:
            return Response(
                {'detail': 'No puedes desactivar tu propia cuenta.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if not user.is_active:
            return Response(
                {'detail': 'El usuario ya está inactivo.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if _es_ultimo_admin(user):
            return Response(
                {'detail': 'No puedes desactivar al último administrador activo.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            user.is_active = False
            user.save(update_fields=['is_active'])
            _blacklist_refresh_tokens(user)
            _registrar_auditoria(
                actor=request.user,
                accion=RegistroAuditoria.Accion.DESACTIVAR_USUARIO,
                objetivo=user,
                detalle=f'Usuario {user.username} desactivado; sus sesiones se invalidaron.',
            )
        return Response(UsuarioAdminSerializer(user).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='restablecer-password')
    def restablecer_password(self, request, pk=None):
        user = self.get_object()
        password_temporal = _generar_password_temporal()

        with transaction.atomic():
            user.set_password(password_temporal)
            user.debe_cambiar_password = True
            user.save(update_fields=['password', 'debe_cambiar_password'])
            _blacklist_refresh_tokens(user)
            _registrar_auditoria(
                actor=request.user,
                accion=RegistroAuditoria.Accion.RESTABLECER_PASSWORD,
                objetivo=user,
                detalle=(
                    f'Credenciales restablecidas para {user.username}; '
                    'debe cambiar la contraseña al iniciar sesión.'
                ),
            )

        return Response(
            {
                'mensaje': 'Contraseña temporal generada. Se muestra una sola vez.',
                'password_temporal': password_temporal,
                'usuario': UsuarioAdminSerializer(user).data,
            },
            status=status.HTTP_200_OK,
        )


class AuditoriaViewSet(viewsets.ReadOnlyModelViewSet):
    """GET /api/auth/auditoria/ — bitácora de administración de usuarios."""

    serializer_class = AuditoriaSerializer
    permission_classes = (IsAdmin,)
    pagination_class = UsuariosPagination

    def get_queryset(self):
        queryset = RegistroAuditoria.objects.select_related('usuario', 'objetivo').all()

        accion = self.request.query_params.get('accion')
        if accion in RegistroAuditoria.Accion.values:
            queryset = queryset.filter(accion=accion)

        usuario = self.request.query_params.get('usuario')
        if usuario and usuario.isdigit():
            queryset = queryset.filter(Q(usuario_id=usuario) | Q(objetivo_id=usuario))

        query = self.request.query_params.get('q')
        if query:
            queryset = queryset.filter(
                Q(objetivo_username__icontains=query)
                | Q(detalle__icontains=query)
                | Q(usuario__username__icontains=query)
            )

        desde = _fecha_param(self.request.query_params.get('desde'))
        if desde:
            queryset = queryset.filter(fecha_hora__date__gte=desde)

        hasta = _fecha_param(self.request.query_params.get('hasta'))
        if hasta:
            queryset = queryset.filter(fecha_hora__date__lte=hasta)

        return queryset


class PermisosView(APIView):
    """GET /api/auth/permisos/ — matriz de permisos por rol para el dueño."""

    permission_classes = (IsAdmin,)

    def get(self, request, *args, **kwargs):
        return Response(
            {
                'roles': [
                    {'value': value, 'label': label}
                    for value, label in User.Rol.choices
                ],
                'acciones': [
                    {**accion, 'roles': [str(rol) for rol in accion['roles']]}
                    for accion in MATRIZ_PERMISOS
                ],
            },
            status=status.HTTP_200_OK,
        )
