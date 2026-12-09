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

    ROLES = (User.Rol.ADMIN, User.Rol.SECRETARIA, User.Rol.REPARTIDOR)


class PuedeAsignarPedido(TieneUnoDeLosRoles):
    """RF-REP-02: la asignación de la ruta la hace dueño o secretaría."""

    ROLES = (User.Rol.ADMIN, User.Rol.SECRETARIA)


class PuedeRegistrarVenta(TieneUnoDeLosRoles):
    """RF-VEN-01/RN-07: la venta se registra desde el celular del repartidor."""

    ROLES = (User.Rol.ADMIN, User.Rol.REPARTIDOR)


class PuedeConciliarFise(TieneUnoDeLosRoles):
    """RN-06: solo el dueño afilia/canjea los vales por SMS."""

    ROLES = (User.Rol.ADMIN,)


class PuedeRegistrarPago(TieneUnoDeLosRoles):
    """RF-VEN-03: cobros posteriores de fiados.

    Los registra el dueño o el repartidor que cobra en campo. El pago queda
    atribuido a quien lo registra (``Pago.registrado_por``), no al repartidor
    de la venta original.
    """

    ROLES = (User.Rol.ADMIN, User.Rol.REPARTIDOR)


class PuedeVerEstadoCuenta(TieneUnoDeLosRoles):
    """RF-VEN-07/HU-15: consulta del estado de cuenta del cliente.

    El repartidor puede consultarlo (respuesta Q9), pero no modificar la
    venta ni sus pagos desde esta vista.
    """

    ROLES = (User.Rol.ADMIN, User.Rol.REPARTIDOR)


class PuedeGestionarCierre(TieneUnoDeLosRoles):
    """RN-20: solo el repartidor registra el cierre; el dueño cuadra/concilia."""

    ROLES = (User.Rol.REPARTIDOR,)


class PuedeConciliarCierre(TieneUnoDeLosRoles):
    ROLES = (User.Rol.ADMIN,)


class PuedeConsultarCierre(TieneUnoDeLosRoles):
    """Los cierres solo son visibles para el dueño y el repartidor asignado."""

    ROLES = (User.Rol.ADMIN, User.Rol.REPARTIDOR)


# Matriz que consume la pestaña "Permisos por rol" del módulo de usuarios.
# Reutiliza los mismos ROLES de los permisos del backend para que la vista y la
# API no se desalineen al cambiar una regla.
TODOS_LOS_ROLES = tuple(User.Rol.values)

MATRIZ_PERMISOS = [
    {
        'clave': 'iniciar-sesion',
        'accion': 'Iniciar sesión',
        'detalle': 'Acceso al sistema con credenciales propias.',
        'roles': TODOS_LOS_ROLES,
    },
    {
        'clave': 'dashboard-reportes',
        'accion': 'Ver dashboard y reportes',
        'detalle': 'Panel de alertas y reportes con exportación.',
        'roles': IsAdmin.ROLES,
    },
    {
        'clave': 'ver-maestros',
        'accion': 'Ver productos, clientes y stock',
        'detalle': 'Consulta de maestros, precios e inventario.',
        'roles': TODOS_LOS_ROLES,
    },
    {
        'clave': 'editar-maestros',
        'accion': 'Crear y editar productos y clientes',
        'detalle': 'Altas, ediciones y activación/desactivación.',
        'roles': IsAdminOrAlmacen.ROLES,
    },
    {
        'clave': 'carga-inicial',
        'accion': 'Registrar carga inicial',
        'detalle': 'Stock, préstamos vigentes y deudas heredadas.',
        'roles': IsAdmin.ROLES,
    },
    {
        'clave': 'leer-movimientos',
        'accion': 'Leer movimientos de inventario',
        'detalle': 'Historial con usuario y fecha.',
        'roles': TODOS_LOS_ROLES,
    },
    {
        'clave': 'crear-movimientos',
        'accion': 'Registrar entradas y salidas de balones',
        'detalle': 'RN-11: almacén y chofer operan el patio.',
        'roles': IsAdminOrAlmacenOrChofer.ROLES,
    },
    {
        'clave': 'leer-prestamos',
        'accion': 'Leer préstamos',
        'detalle': 'El repartidor solo ve los préstamos que tiene asignados.',
        'roles': TODOS_LOS_ROLES,
    },
    {
        'clave': 'crear-prestamos',
        'accion': 'Registrar préstamos',
        'detalle': 'Préstamo manual y heredado de una entrega (RN-03/RN-17).',
        'roles': IsAdminOrRepartidor.ROLES,
    },
    {
        'clave': 'devolver-prestamos',
        'accion': 'Registrar devolución de préstamos',
        'detalle': 'Suma vacíos al almacén (RN-16).',
        'roles': PuedeDevolverPrestamo.ROLES,
    },
    {
        'clave': 'registrar-pedidos',
        'accion': 'Registrar pedidos',
        'detalle': 'Alta de pedidos con zona o dirección libre.',
        'roles': PuedeRegistrarPedido.ROLES,
    },
    {
        'clave': 'asignar-pedidos',
        'accion': 'Asignar pedidos a repartidores',
        'detalle': 'Armado diario de la ruta (RN-10).',
        'roles': PuedeAsignarPedido.ROLES,
    },
    {
        'clave': 'entregar-pedidos',
        'accion': 'Entregar o marcar pedidos no entregados',
        'detalle': 'Registro de la entrega en campo.',
        'roles': PuedeRegistrarVenta.ROLES,
    },
    {
        'clave': 'registrar-cobros',
        'accion': 'Registrar cobros posteriores',
        'detalle': 'Pagos de fiados y vales FISE (RF-VEN-03).',
        'roles': PuedeRegistrarPago.ROLES,
    },
    {
        'clave': 'registrar-cierre',
        'accion': 'Registrar cierre de caja',
        'detalle': 'Solo el repartidor rinde el efectivo del día (RN-20).',
        'roles': PuedeGestionarCierre.ROLES,
    },
    {
        'clave': 'conciliar-cierres',
        'accion': 'Conciliar cierres de caja',
        'detalle': 'El dueño cuadra el efectivo contra el sistema.',
        'roles': PuedeConciliarCierre.ROLES,
    },
    {
        'clave': 'conciliar-fise',
        'accion': 'Conciliar vales FISE',
        'detalle': 'Confirmación por SMS del dueño (RN-06).',
        'roles': PuedeConciliarFise.ROLES,
    },
    {
        'clave': 'administrar-usuarios',
        'accion': 'Administrar usuarios y roles',
        'detalle': 'Altas, bajas, roles, credenciales y bitácora.',
        'roles': IsAdmin.ROLES,
    },
]
