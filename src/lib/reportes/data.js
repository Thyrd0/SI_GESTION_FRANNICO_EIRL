import { addDays, daysBetween, isoDate, parseISODate, startOfToday } from '../dates'

// Catálogo del módulo F8. Las etiquetas cortas se usan en las pestañas.
export const REPORTES = [
  {
    id: 'resumen',
    label: 'Resumen ejecutivo',
    short: 'Resumen',
    title: 'Resumen ejecutivo',
    description:
      'Indicadores y alertas para decidir qué atender primero: cobranza, balones prestados, vales por conciliar y reposición de stock.',
  },
  {
    id: 'ventas',
    label: 'Ventas por periodo',
    short: 'Ventas',
    title: 'Ventas por periodo',
    description:
      'Ventas agrupadas por día, semana o mes, con desglose por repartidor y zona. El cobrado se atribuye a la fecha de la venta.',
  },
  {
    id: 'cobros',
    label: 'Saldos por cobrar',
    short: 'Cobros',
    title: 'Saldos por cobrar',
    description:
      'Deuda pendiente por cliente con antigüedad. Incluye ventas hasta la fecha de corte para no ocultar deudas anteriores al rango.',
  },
  {
    id: 'prestamos',
    label: 'Préstamos vencidos',
    short: 'Préstamos',
    title: 'Préstamos pendientes y vencidos',
    description:
      'Balones en poder de los clientes, ordenados por días de atraso. Un préstamo sin fecha compromiso vence a los 7 días (RN-03).',
  },
  {
    id: 'stock',
    label: 'Rotación de stock',
    short: 'Stock',
    title: 'Rotación de stock',
    description:
      'Entradas y salidas de balones por producto en el periodo frente al stock actual. No existe histórico de stock promedio, por eso la rotación es una aproximación.',
  },
  {
    id: 'fise',
    label: 'Vales FISE',
    short: 'FISE',
    title: 'Vales FISE',
    description:
      'Vales registrados contra vales conciliados por el dueño, con antigüedad de los pendientes y detalle por cliente.',
  },
  {
    id: 'caja',
    label: 'Cierres vs cobros',
    short: 'Caja',
    title: 'Cierres de caja vs cobros',
    description:
      'Comparación diaria entre el efectivo declarado en el cierre del repartidor y los cobros registrados en el sistema.',
  },
  {
    id: 'inventario',
    label: 'Inventario detallado',
    short: 'Inventario',
    title: 'Inventario detallado',
    description:
      'Movimientos de balones por tipo, producto y estado, tal como los registra almacén, chofer y repartidores.',
  },
  {
    id: 'rankings',
    label: 'Rankings y clientes',
    short: 'Rankings',
    title: 'Rankings y clientes',
    description:
      'Productos y repartidores con mayor venta, además de los clientes con más deuda y más balones prestados.',
  },
]

export const PERIODOS = [
  { id: 'hoy', label: 'Hoy' },
  { id: '7d', label: '7 días' },
  { id: '30d', label: '30 días' },
  { id: 'mes', label: 'Mes' },
  { id: 'todo', label: 'Todo' },
]

export const AGRUPACIONES = [
  { id: 'dia', label: 'Día' },
  { id: 'semana', label: 'Semana' },
  { id: 'mes', label: 'Mes' },
]

export const STOCK_MINIMO = 10

export const BUCKETS_ANTIGUEDAD = [
  'Al día',
  '1 a 15 días',
  '16 a 30 días',
  '31 a 60 días',
  'Más de 60 días',
]

export function rangoPeriodo(id, hoy = startOfToday()) {
  const hasta = isoDate(hoy)
  if (id === '7d') return { desde: isoDate(addDays(hoy, -6)), hasta }
  if (id === '30d') return { desde: isoDate(addDays(hoy, -29)), hasta }
  if (id === 'mes') return { desde: isoDate(new Date(hoy.getFullYear(), hoy.getMonth(), 1, 12)), hasta }
  if (id === 'todo') return { desde: '2000-01-01', hasta }
  return { desde: hasta, hasta }
}

export function datePart(value) {
  return value ? String(value).slice(0, 10) : ''
}

export function num(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

export function suma(lista, selector = () => 1) {
  return lista.reduce((total, item) => total + num(selector(item)), 0)
}

export function agrupar(lista, keyFn) {
  const mapa = new Map()
  lista.forEach((item) => {
    const clave = keyFn(item)
    if (!mapa.has(clave)) mapa.set(clave, [])
    mapa.get(clave).push(item)
  })
  return mapa
}

// Ordena en el mismo arreglo para poder usar `ordenar(lista, selector)` como acción.
export function ordenar(lista, selector, direccion = 'desc') {
  const factor = direccion === 'asc' ? 1 : -1
  lista.sort((a, b) => {
    const av = selector(a)
    const bv = selector(b)
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * factor
    return String(av).localeCompare(String(bv), 'es') * factor
  })
  return lista
}

export function enRango(value, desde, hasta) {
  const fecha = datePart(value)
  if (!fecha) return false
  if (desde && fecha < desde) return false
  if (hasta && fecha > hasta) return false
  return true
}

export function hastaCorte(value, hasta) {
  const fecha = datePart(value)
  return Boolean(fecha) && (!hasta || fecha <= hasta)
}

export function bucketAntiguedad(dias) {
  if (dias <= 0) return BUCKETS_ANTIGUEDAD[0]
  if (dias <= 15) return BUCKETS_ANTIGUEDAD[1]
  if (dias <= 30) return BUCKETS_ANTIGUEDAD[2]
  if (dias <= 60) return BUCKETS_ANTIGUEDAD[3]
  return BUCKETS_ANTIGUEDAD[4]
}

export function diasAtrasoVenta(venta) {
  const calculado = num(venta.diasAtraso)
  if (calculado > 0) return calculado
  const limite = venta.fechaLimite || venta.compromiso || null
  if (limite) return Math.max(0, daysBetween(parseISODate(limite), startOfToday()))
  if (!venta.fecha) return 0
  return Math.max(0, daysBetween(addDays(parseISODate(venta.fecha), 7), startOfToday()))
}

export function diasAtrasoPrestamo(prestamo) {
  if (prestamo.estado !== 'ACTIVO') return 0
  const compromiso = prestamo.compromiso || null
  const limite = compromiso
    ? parseISODate(compromiso)
    : prestamo.fechaPrestamo
      ? addDays(parseISODate(prestamo.fechaPrestamo), 7)
      : null
  if (!limite) return 0
  return Math.max(0, daysBetween(limite, startOfToday()))
}

export function clavePeriodo(fecha, agrupacion) {
  const dia = datePart(fecha)
  if (agrupacion === 'mes') return dia.slice(0, 7)
  if (agrupacion === 'semana') {
    const base = parseISODate(dia)
    if (!base) return dia
    const diaSemana = (base.getDay() + 6) % 7
    return isoDate(addDays(base, -diaSemana))
  }
  return dia
}

export function etiquetaPeriodo(clave, agrupacion) {
  if (agrupacion === 'mes') {
    const [year, month] = String(clave).split('-').map(Number)
    if (!year || !month) return String(clave)
    const texto = new Intl.DateTimeFormat('es-PE', { month: 'long', year: 'numeric' }).format(
      new Date(year, month - 1, 1, 12),
    )
    return texto.charAt(0).toUpperCase() + texto.slice(1)
  }
  if (agrupacion === 'semana') return `Semana del ${clave}`
  return String(clave)
}

export function pagosDeVenta(venta) {
  return Array.isArray(venta.pagos) ? venta.pagos : []
}

export function pagosEnPeriodo(ventas, desde, hasta) {
  return ventas.flatMap((venta) =>
    pagosDeVenta(venta)
      .filter((pago) => enRango(pago.fecha_hora, desde, hasta))
      .map((pago) => ({ ...pago, venta })),
  )
}

export function prepararDatos(ctx, filtros) {
  const {
    sales = [],
    vales = [],
    loans = [],
    movements = [],
    orders = [],
    cierres = [],
    inventory = [],
    products = [],
  } = ctx
  const { desde = '', hasta = '', repartidor = '', zona = '' } = filtros

  // La zona vive en el pedido, no en la venta; el mapa se arma con todos los pedidos.
  const zonaPorVenta = new Map()
  orders.forEach((pedido) => {
    if (pedido.ventaId != null) zonaPorVenta.set(String(pedido.ventaId), pedido.zona || 'Sin zona')
  })
  const repartidorPorVenta = new Map()
  sales.forEach((venta) => repartidorPorVenta.set(String(venta.id), venta.repartidor || 'Sin asignar'))

  const ventasActivas = sales.filter((venta) => venta.estado !== 'ANULADA')
  const coincideRepartidor = (valor) => !repartidor || valor === repartidor
  const coincideZona = (valor) => !zona || valor === zona

  const ventasHasta = ventasActivas.filter(
    (venta) => hastaCorte(venta.fecha, hasta) && coincideRepartidor(venta.repartidor) && coincideZona(zonaPorVenta.get(String(venta.id)) || 'Sin zona'),
  )
  const ventas = ventasHasta.filter((venta) => enRango(venta.fecha, desde, hasta))

  const repartidorDeVale = (vale) => {
    const id = String(vale.venta || '').replace(/\D/g, '')
    return repartidorPorVenta.get(id) || 'Sin asignar'
  }
  const valesHasta = vales.filter(
    (vale) => hastaCorte(vale.fecha, hasta) && coincideRepartidor(repartidorDeVale(vale)),
  )
  const valesPeriodo = valesHasta.filter((vale) => enRango(vale.fecha, desde, hasta))

  const prestamos = loans.filter((prestamo) => coincideRepartidor(prestamo.repartidor))
  const prestamosPeriodo = prestamos.filter((prestamo) => enRango(prestamo.fechaPrestamo, desde, hasta))

  // Los movimientos son globales (RN-07): no se filtran por repartidor.
  const movimientos = movements.filter((movimiento) => enRango(movimiento.fecha, desde, hasta))
  const pedidos = orders.filter(
    (pedido) =>
      enRango(pedido.fecha, desde, hasta) &&
      coincideRepartidor(pedido.repartidor) &&
      coincideZona(pedido.zona || 'Sin zona'),
  )
  const cierresFiltrados = cierres.filter(
    (cierre) => enRango(cierre.fecha, desde, hasta) && coincideRepartidor(cierre.repartidor),
  )

  const diasPeriodo = Math.min(
    3650,
    Math.max(1, daysBetween(parseISODate(desde) || startOfToday(), parseISODate(hasta) || startOfToday()) + 1),
  )

  return {
    filtros,
    ventas,
    ventasHasta,
    vales: valesPeriodo,
    valesHasta,
    prestamos,
    prestamosPeriodo,
    movimientos,
    pedidos,
    cierres: cierresFiltrados,
    products,
    inventory,
    zonaDe: (ventaId) => zonaPorVenta.get(String(ventaId)) || 'Sin zona',
    diasPeriodo,
  }
}

export function columna(key, label, type = 'text') {
  return { key, label, type }
}

export function seccion(title, columns, rows, note = '') {
  return { title, columns, rows, note }
}
