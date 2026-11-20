from rest_framework.permissions import BasePermission

from .models import User


class TieneUnoDeLosRoles(BasePermission):
    """Base para permisos por rol; evita comparar cadenas sueltas en cada vista."""

    ROLES = ()

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and request.user.rol in self.ROLES
        )


class IsAdmin(TieneUnoDeLosRoles):
    """Solo el dueño/administrador puede ejecutar la acción."""

    ROLES = (User.Rol.ADMIN,)


class IsAdminOrAlmacen(TieneUnoDeLosRoles):
    """Maestros de clientes y productos (ADMIN y ALMACÉN)."""

    ROLES = (User.Rol.ADMIN, User.Rol.ALMACEN)


class IsAdminOrAlmacenOrChofer(TieneUnoDeLosRoles):
    """RN-11: entradas y salidas de balones las registran almacén y chofer."""

    ROLES = (User.Rol.ADMIN, User.Rol.ALMACEN, User.Rol.CHOFER)


class IsAdminOrRepartidor(TieneUnoDeLosRoles):
    """RN-03/RF-INV-05: préstamos los registra el repartidor o el dueño."""

    ROLES = (User.Rol.ADMIN, User.Rol.REPARTIDOR)


class PuedeDevolverPrestamo(TieneUnoDeLosRoles):
    """
    RF-INV-06/RN-16: la devolución se registra desde el campo o desde almacén.
    Se incluye a CHOFER como supuesto por confirmar (RN-11 lo habilita para
    entradas y salidas de balones, y la devolución suma vacíos al almacén).
    """

    ROLES = (
        User.Rol.ADMIN,
        User.Rol.REPARTIDOR,
        User.Rol.ALMACEN,
        User.Rol.CHOFER,
    )
