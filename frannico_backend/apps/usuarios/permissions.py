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
    Se incluye a CHOFER (confirmado): RN-11 lo habilita para entradas y salidas
    de balones, y la devolución suma vacíos al almacén.
    """

    ROLES = (
        User.Rol.ADMIN,
        User.Rol.REPARTIDOR,
        User.Rol.ALMACEN,
        User.Rol.CHOFER,
    )


class PuedeRegistrarPedido(TieneUnoDeLosRoles):
    """RF-REP-01 / respuesta Q4: pedidos los registran dueño, secretaría y repartidor."""

    ROLES = (User.Rol.ADMIN, User.Rol.SECRETARIADO, User.Rol.REPARTIDOR)


class PuedeAsignarPedido(TieneUnoDeLosRoles):
    """RF-REP-02: la asignación de la ruta la hace dueño o secretaría."""

    ROLES = (User.Rol.ADMIN, User.Rol.SECRETARIADO)


class PuedeRegistrarVenta(TieneUnoDeLosRoles):
    """RF-VEN-01/RN-07: la venta se registra desde el celular del repartidor."""

    ROLES = (User.Rol.ADMIN, User.Rol.REPARTIDOR)


class PuedeConciliarFise(TieneUnoDeLosRoles):
    """RN-06: solo el dueño afilia/canjea los vales por SMS."""

    ROLES = (User.Rol.ADMIN,)


class PuedeRegistrarPago(TieneUnoDeLosRoles):
    """RF-VEN-03: cobros posteriores de fiados.

    Los registra el dueño, el repartidor que cobra en campo o secretaría
    cuando el cliente paga en oficina. El pago queda atribuido a quien lo
    registra (``Pago.registrado_por``), no al repartidor de la venta original.
    """

    ROLES = (User.Rol.ADMIN, User.Rol.REPARTIDOR, User.Rol.SECRETARIADO)


class PuedeVerEstadoCuenta(TieneUnoDeLosRoles):
    """RF-VEN-07/HU-15: consulta del estado de cuenta del cliente.

    El repartidor puede consultarlo (respuesta Q9), pero no modificar la
    venta ni sus pagos desde esta vista.
    """

    ROLES = (User.Rol.ADMIN, User.Rol.REPARTIDOR, User.Rol.SECRETARIADO)


class PuedeGestionarCierre(TieneUnoDeLosRoles):
    """RN-20: solo el repartidor registra el cierre; el dueño cuadra/concilia."""

    ROLES = (User.Rol.REPARTIDOR,)


class PuedeConciliarCierre(TieneUnoDeLosRoles):
    ROLES = (User.Rol.ADMIN,)
