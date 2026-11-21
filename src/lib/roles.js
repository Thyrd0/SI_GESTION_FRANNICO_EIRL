// Roles del negocio (ver §3 de Contexto_Proyecto_FranNico.md).
export const ROLES = {
  ADMIN: 'ADMIN',
  REPARTIDOR: 'REPARTIDOR',
  ALMACEN: 'ALMACEN',
  CHOFER: 'CHOFER',
  SECRETARIADO: 'SECRETARIADO',
}

export const ROLE_LABELS = {
  [ROLES.ADMIN]: 'Administrador',
  [ROLES.REPARTIDOR]: 'Repartidor',
  [ROLES.ALMACEN]: 'Encargado de almacén',
  [ROLES.CHOFER]: 'Chofer de camión',
  [ROLES.SECRETARIADO]: 'Secretariado',
}

// Página de entrada según el rol: el dueño y el repartidor arrancan en ruta;
// almacén y chofer arrancan donde registran movimientos de balones.
export const HOME_BY_ROLE = {
  [ROLES.ADMIN]: '/ruta',
  [ROLES.REPARTIDOR]: '/ruta',
  [ROLES.ALMACEN]: '/inventario',
  [ROLES.CHOFER]: '/inventario',
  [ROLES.SECRETARIADO]: '/pedidos',
}
