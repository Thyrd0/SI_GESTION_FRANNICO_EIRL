// Roles del negocio (ver §3 de Contexto_Proyecto_FranNico.md).
export const ROLES = {
  ADMIN: 'ADMIN',
  REPARTIDOR: 'REPARTIDOR',
  ALMACEN: 'ALMACEN',
  CHOFER: 'CHOFER',
  SECRETARIA: 'SECRETARIA',
}

export const ROLE_LABELS = {
  [ROLES.ADMIN]: 'Administrador',
  [ROLES.REPARTIDOR]: 'Repartidor',
  [ROLES.ALMACEN]: 'Encargado de almacén',
  [ROLES.CHOFER]: 'Chofer de camión',
  [ROLES.SECRETARIA]: 'Secretaría',
}

// Página de entrada según el rol: el dueño arranca en su dashboard de alertas;
// el repartidor en la ruta y almacén/chofer donde registran movimientos.
export const HOME_BY_ROLE = {
  [ROLES.ADMIN]: '/dashboard',
  [ROLES.REPARTIDOR]: '/ruta',
  [ROLES.ALMACEN]: '/inventario',
  [ROLES.CHOFER]: '/inventario',
  [ROLES.SECRETARIA]: '/pedidos',
}
