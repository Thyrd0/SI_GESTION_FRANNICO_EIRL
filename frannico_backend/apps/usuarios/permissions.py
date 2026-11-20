from rest_framework.permissions import BasePermission


class IsAdmin(BasePermission):
    """Solo el dueño/administrador puede ejecutar la acción."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.rol == 'ADMIN')


class IsAdminOrAlmacen(BasePermission):
    """Acceso para tareas de maestros y movimientos de almacén."""

    ROLES = ('ADMIN', 'ALMACEN')

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.rol in self.ROLES
        )
