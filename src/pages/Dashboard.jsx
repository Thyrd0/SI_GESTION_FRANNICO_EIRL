import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ClipboardX,
  Clock,
  HandCoins,
  RefreshCw,
  Siren,
  Ticket,
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { CobranzaChart, PedidosChart, StockChart } from '../components/DashboardCharts'
import { CylinderGlyph } from '../components/CylinderGlyph'
import { dueInfo, isoDate, longDate, shortDate, startOfToday } from '../lib/dates'
import { money, number } from '../lib/format'
import { useSpring } from '../lib/motion'

// RN-21: avisar cuando los llenos de un producto sean <= 10.
const STOCK_MINIMO = 10

const FILTROS = [
  { id: 'todas', label: 'Todas' },
  { id: 'prestamos', label: 'Préstamos' },
  { id: 'fiados', label: 'Fiados' },
  { id: 'pedidos', label: 'Pedidos' },
  { id: 'stock', label: 'Stock' },
]

const TONO_CAJA = {
  red: 'border-flame/20 bg-flame/5 text-flame',
  amber: 'border-brass/25 bg-brass-soft text-brass',
}

const TONO_TEXTO = {
  red: 'text-flame',
  amber: 'text-brass',
}

const num = (value) => Number(value || 0)
const datePart = (value) => (value ? String(value).slice(0, 10) : '')

function ventaVencida(sale) {
  return Boolean(sale.estaVencida) || dueInfo(sale.compromiso, sale.fecha, 7).diff < 0
}

function buildAlertas({ loans, sales, orders, products }) {
  const prestamos = loans
    .map((loan) => {
      if (loan.estado !== 'ACTIVO') return null
      const due = dueInfo(loan.compromiso, loan.fechaPrestamo, 7)
      if (!loan.estaVencido && due.diff >= 0) return null
      const dias = Math.max(loan.diasAtraso, due.diff < 0 ? Math.abs(due.diff) : 0)
      const cantidad = num(loan.cantidad)
      return {
        id: `prestamo-${loan.id}`,
        categoria: 'prestamos',
        categoriaLabel: 'Préstamo',
        icon: ArrowLeftRight,
        tono: 'red',
        titulo: `${loan.cliente} · ${cantidad} ${cantidad === 1 ? 'balón' : 'balones'} prestados`,
        detalle: `${loan.productoNombre || 'Balón'}${loan.marca ? ` · ${loan.marca}` : ''}${
          loan.repartidor ? ` · ${loan.repartidor}` : ''
        }`,
        meta: `${due.automatic ? 'Plazo automático de 7 días' : `Compromiso ${shortDate(loan.compromiso)}`} · ${dias} ${dias === 1 ? 'día' : 'días'}`,
        valor: `${number(cantidad)} ${cantidad === 1 ? 'balón' : 'balones'}`,
        valorNum: cantidad,
        dias,
        urgencia: 100 + Math.min(dias, 60),
        action: { label: 'Gestionar préstamo', path: '/prestamos/gestion' },
        detalles: [
          { label: 'Cliente', value: `${loan.cliente}${loan.documento ? ` · ${loan.documento}` : ''}` },
          { label: 'Teléfono', value: loan.telefono || 'Sin teléfono registrado' },
          { label: 'Préstamo', value: shortDate(datePart(loan.fechaPrestamo), true) },
          {
            label: 'Fecha límite',
            value: loan.compromiso
              ? shortDate(loan.compromiso, true)
              : `Automática: ${shortDate(due.target, true)}`,
          },
          { label: 'Repartidor', value: loan.repartidor || 'No asignado' },
        ],
      }
    })
    .filter(Boolean)

  const fiados = sales
    .map((sale) => {
      if (sale.estado === 'ANULADA' || num(sale.saldo) <= 0) return null
      const due = dueInfo(sale.compromiso, sale.fecha, 7)
      if (!ventaVencida(sale)) return null
      const dias = Math.max(sale.diasAtraso, due.diff < 0 ? Math.abs(due.diff) : 0)
      const saldo = num(sale.saldo)
      return {
        id: `venta-${sale.id}`,
        categoria: 'fiados',
        categoriaLabel: 'Fiado',
        icon: HandCoins,
        tono: 'red',
        titulo: `${sale.cliente} · Venta #${sale.id}`,
        detalle: `${sale.estadoLabel || 'Con saldo'} · ${sale.repartidor || 'Sin repartidor'}`,
        meta: `${
          due.automatic ? 'Sin fecha pactada · alerta a los 7 días' : `Compromiso ${shortDate(sale.compromiso)}`
        } · ${dias} ${dias === 1 ? 'día' : 'días'}`,
        valor: money(saldo),
        valorNum: saldo,
        dias,
        urgencia: 95 + Math.min(dias, 60),
        action: { label: 'Ir a ventas y cobros', path: '/ventas' },
        detalles: [
          { label: 'Cliente', value: sale.cliente },
          { label: 'Total de la venta', value: money(sale.total) },
          { label: 'Saldo pendiente', value: money(saldo) },
          { label: 'Venta', value: shortDate(datePart(sale.fecha), true) },
          {
            label: 'Fecha límite',
            value: sale.compromiso
              ? shortDate(sale.compromiso, true)
              : `Automática: ${shortDate(due.target, true)}`,
          },
        ],
      }
    })
    .filter(Boolean)

  const hoy = isoDate(startOfToday())
  const noEntregados = orders
    .filter((order) => order.estado === 'no-entregado')
    .map((order) => {
      const dias = Math.abs(dueInfo(datePart(order.fecha)).diff)
      return {
        id: `pedido-fallido-${order.id}`,
        categoria: 'pedidos',
        categoriaLabel: 'Pedido',
        icon: ClipboardX,
        tono: 'red',
        titulo: `${order.cliente} · Pedido #${order.id}`,
        detalle: `${order.direccion}${order.zona ? ` · Zona ${order.zona}` : ''}`,
        meta: `No entregado · ${order.motivoNoEntrega || 'sin motivo registrado'}`,
        valor: money(order.total),
        valorNum: num(order.total),
        dias,
        urgencia: 80 + Math.min(dias, 30),
        action: { label: 'Ir a pedidos', path: '/pedidos' },
        detalles: [
          { label: 'Cliente', value: order.cliente },
          { label: 'Dirección', value: order.direccion },
          { label: 'Repartidor', value: order.repartidor || 'Sin asignar' },
          { label: 'Fecha del pedido', value: shortDate(datePart(order.fecha), true) },
          { label: 'Motivo', value: order.motivoNoEntrega || 'Sin motivo registrado' },
        ],
      }
    })

  const pendientesAyer = orders
    .filter((order) => order.estado === 'pendiente' && datePart(order.fecha) < hoy)
    .map((order) => {
      const dias = Math.abs(dueInfo(datePart(order.fecha)).diff)
      return {
        id: `pedido-pendiente-${order.id}`,
        categoria: 'pedidos',
        categoriaLabel: 'Pedido',
        icon: Clock,
        tono: 'amber',
        titulo: `${order.cliente} · Pedido #${order.id}`,
        detalle: `${order.direccion}${order.zona ? ` · Zona ${order.zona}` : ''}`,
        meta: `Pendiente desde el ${shortDate(datePart(order.fecha))}`,
        valor: money(order.total),
        valorNum: num(order.total),
        dias,
        urgencia: 70 + Math.min(dias, 30),
        action: { label: 'Ir a pedidos', path: '/pedidos' },
        detalles: [
          { label: 'Cliente', value: order.cliente },
          { label: 'Dirección', value: order.direccion },
          { label: 'Repartidor', value: order.repartidor || 'Sin asignar' },
          { label: 'Fecha del pedido', value: shortDate(datePart(order.fecha), true) },
        ],
      }
    })

  const bajos = products
    .filter((product) => product.activo !== false && num(product.stockLlenos) <= STOCK_MINIMO)
    .sort((a, b) => num(a.stockLlenos) - num(b.stockLlenos))
    .map((product) => {
      const llenos = num(product.stockLlenos)
      return {
        id: `stock-${product.id}`,
        categoria: 'stock',
        categoriaLabel: 'Stock',
        icon: Boxes,
        tono: llenos === 0 ? 'red' : 'amber',
        titulo: `${product.nombre}${product.marca ? ` · ${product.marca}` : ''}`,
        detalle: `${product.stockVacios} vacíos · ${product.stockPrestados} prestados`,
        meta: `Alerta de reposición (RN-21) · ${STOCK_MINIMO} llenos o menos`,
        valor: `${number(llenos)} ${llenos === 1 ? 'lleno' : 'llenos'}`,
        valorNum: llenos,
        dias: 0,
        urgencia: llenos === 0 ? 90 : 60 + (STOCK_MINIMO - llenos),
        action: { label: 'Ver inventario', path: '/inventario' },
        detalles: [
          { label: 'Producto', value: product.nombre },
          { label: 'Marca y tamaño', value: `${product.marca || '—'} · ${product.tamano || '—'}` },
          { label: 'Llenos', value: number(llenos) },
          { label: 'Vacíos', value: number(product.stockVacios) },
          { label: 'Prestados', value: number(product.stockPrestados) },
        ],
      }
    })

  const alertas = [...prestamos, ...fiados, ...noEntregados, ...pendientesAyer, ...bajos].sort(
    (a, b) => b.urgencia - a.urgencia || a.id.localeCompare(b.id),
  )

  const vigentes = sales.filter((sale) => sale.estado !== 'ANULADA')
  const vencidas = vigentes.filter(ventaVencida)
  const alDia = vigentes.filter((sale) => !ventaVencida(sale))
  const cobrado = vigentes.reduce((total, sale) => total + num(sale.pagado), 0)
  const montoAlDia = alDia.reduce((total, sale) => total + num(sale.saldo), 0)
  const montoVencido = vencidas.reduce((total, sale) => total + num(sale.saldo), 0)

  const stockSeries = products
    .filter((product) => product.activo !== false)
    .slice()
    .sort((a, b) => num(a.stockLlenos) - num(b.stockLlenos))
    .slice(0, 5)
    .map((product) => {
      const llenos = num(product.stockLlenos)
      const vacios = num(product.stockVacios)
      const prestados = num(product.stockPrestados)
      return {
        id: product.id ?? product.nombre,
        nombre: product.nombre,
        llenos,
        vacios,
        prestados,
        total: llenos + vacios + prestados,
        bajo: llenos <= STOCK_MINIMO,
      }
    })

  return {
    alertas,
    bajos,
    cobranza: {
      total: cobrado + montoAlDia + montoVencido,
      segmentos: [
        {
          id: 'cobrado',
          label: 'Cobrado',
          value: cobrado,
          tone: 'pino',
          note: 'Pagos ya registrados en las ventas vigentes.',
        },
        {
          id: 'alDia',
          label: 'Por cobrar al día',
          value: montoAlDia,
          tone: 'brass',
          note: 'Saldos dentro del plazo acordado o de los 7 días por defecto.',
        },
        {
          id: 'vencido',
          label: 'Vencido',
          value: montoVencido,
          tone: 'flame',
          note: 'Fiados que superaron su fecha límite de pago.',
        },
      ],
    },
    pedidos: {
      total: orders.length,
      segmentos: [
        {
          id: 'entregado',
          label: 'Entregado',
          value: orders.filter((order) => order.estado === 'entregado').length,
          tone: 'pino',
        },
        {
          id: 'pendiente',
          label: 'Por entregar',
          value: orders.filter((order) => order.estado === 'pendiente').length,
          tone: 'brass',
        },
        {
          id: 'noEntregado',
          label: 'No entregado',
          value: orders.filter((order) => order.estado === 'no-entregado').length,
          tone: 'flame',
        },
      ],
    },
    stockSeries,
    resumen: {
      prestamosVencidos: prestamos.length,
      balonesVencidos: prestamos.reduce((total, alerta) => total + alerta.valorNum, 0),
      fiadosVencidos: fiados.length,
      montoVencido: fiados.reduce((total, alerta) => total + alerta.valorNum, 0),
      pedidosNoEntregados: noEntregados.length,
      pedidosPendientes: pendientesAyer.length,
      stockBajo: bajos.length,
      porCobrar: sales
        .filter((sale) => sale.estado !== 'ANULADA' && num(sale.saldo) > 0)
        .reduce((total, sale) => total + num(sale.saldo), 0),
    },
  }
}

function SpringReveal({ id, open, children }) {
  const innerRef = useRef(null)
  const [contentHeight, setContentHeight] = useState(0)

  useLayoutEffect(() => {
    if (innerRef.current) setContentHeight(innerRef.current.scrollHeight)
  }, [children, open])

  const height = useSpring(open ? contentHeight : 0, { response: 0.34, damping: 1 })

  return (
    <div
      id={id}
      aria-hidden={!open}
      className="overflow-hidden transition-opacity duration-200"
      style={{ height: `${height}px`, opacity: open ? 1 : 0 }}
    >
      <div ref={innerRef} className="border-t border-linea bg-hueso/60 px-4 py-3 sm:px-5">
        {children}
      </div>
    </div>
  )
}

function AlertRow({ alerta, abierta, onToggle }) {
  const navigate = useNavigate()
  const Icon = alerta.icon
  const revealId = `detalle-${alerta.id}`

  return (
    <li className="border-b border-linea last:border-b-0">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={abierta}
        aria-controls={revealId}
        className={`flex w-full items-start gap-3 px-4 py-4 text-left sm:px-5 ${
          abierta ? 'bg-hueso' : 'hover:bg-hueso/60'
        }`}
      >
        <span
          className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-[3px] border ${TONO_CAJA[alerta.tono]}`}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge tone={alerta.tono} dot>
              {alerta.categoriaLabel}
            </Badge>
            <span className="text-[11px] font-medium leading-tight text-acero">{alerta.meta}</span>
          </span>
          <span className="mt-1.5 block truncate text-sm font-semibold text-tinta">{alerta.titulo}</span>
          <span className="mt-0.5 block text-xs leading-snug text-acero">{alerta.detalle}</span>
        </span>
        <span className="ml-1 shrink-0 text-right">
          <span
            className={`block font-display text-lg font-bold leading-none tracking-[-0.02em] tabular-nums ${TONO_TEXTO[alerta.tono]}`}
          >
            {alerta.valor}
          </span>
          <ChevronDown
            className={`ml-auto mt-2 h-4 w-4 text-acero transition-transform duration-200 ${
              abierta ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </span>
      </button>

      <SpringReveal id={revealId} open={abierta}>
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {alerta.detalles.map((detalle) => (
            <div key={detalle.label} className="min-w-0">
              <dt className="text-[10px] font-bold uppercase tracking-[0.08em] text-acero">
                {detalle.label}
              </dt>
              <dd className="mt-0.5 break-words text-xs font-medium text-tinta">{detalle.value}</dd>
            </div>
          ))}
        </dl>
        <button
          type="button"
          tabIndex={abierta ? 0 : -1}
          onClick={() => navigate(alerta.action.path)}
          className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded-[3px] border border-linea bg-papel px-3 text-xs font-semibold text-tinta transition-colors hover:border-lpg/40 hover:text-lpg"
        >
          {alerta.action.label}
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </SpringReveal>
    </li>
  )
}

function AlertFilters({ value, onChange }) {
  const tabRefs = useRef([])
  const activeIndex = Math.max(0, FILTROS.findIndex((item) => item.id === value))
  const [indicator, setIndicator] = useState({ x: 0, width: 0 })

  useLayoutEffect(() => {
    function measure() {
      const active = tabRefs.current[activeIndex]
      if (active) setIndicator({ x: active.offsetLeft, width: active.offsetWidth })
    }

    measure()
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure)
      tabRefs.current.forEach((node) => node && observer.observe(node))
      return () => observer.disconnect()
    }
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [activeIndex])

  // Dos resortes independientes: la posición y el ancho no comparten velocidad.
  const x = useSpring(indicator.x, { response: 0.32, damping: 1 })
  const width = useSpring(indicator.width, { response: 0.32, damping: 1 })

  function handleKeyDown(event, index) {
    let next = null
    if (event.key === 'ArrowRight') next = (index + 1) % FILTROS.length
    if (event.key === 'ArrowLeft') next = (index - 1 + FILTROS.length) % FILTROS.length
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = FILTROS.length - 1
    if (next === null) return
    event.preventDefault()
    onChange(FILTROS[next].id)
    tabRefs.current[next]?.focus()
  }

  return (
    <div role="tablist" aria-label="Filtrar alertas" className="relative flex border-b border-linea">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-px h-[2px] bg-flame"
        style={{ transform: `translateX(${x}px)`, width: `${width}px` }}
      />
      {FILTROS.map((item, index) => {
        const active = item.id === value
        return (
          <button
            key={item.id}
            ref={(node) => {
              tabRefs.current[index] = node
            }}
            id={`filtro-${item.id}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls="lista-alertas"
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            className={`min-h-11 flex-1 px-1 text-[11px] font-semibold transition-colors sm:text-xs ${
              active ? 'text-tinta' : 'text-acero hover:text-tinta'
            }`}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}

function KpiCard({ icon: Icon, label, value, note, tono, active, onClick, loading }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${label}: ${loading ? 'cargando' : value}. Ver alertas de esta categoría.`}
      className={`flex min-h-[126px] flex-col items-start justify-between rounded-[3px] border bg-papel px-3.5 py-3.5 text-left transition-colors sm:px-4 ${
        active ? 'border-lpg' : 'border-linea hover:border-acero/50'
      }`}
    >
      <span className="flex w-full items-start justify-between gap-2">
        <span className={`text-[10px] font-bold uppercase leading-tight tracking-[0.08em] ${TONO_TEXTO[tono]}`}>
          {label}
        </span>
        <Icon className={`h-4 w-4 shrink-0 ${TONO_TEXTO[tono]}`} aria-hidden="true" />
      </span>
      <span
        className={`mt-3 block max-w-full truncate font-display text-2xl font-bold leading-none tracking-[-0.03em] tabular-nums text-tinta sm:text-[32px] ${
          loading ? 'text-acero' : ''
        }`}
      >
        {loading ? '—' : value}
      </span>
      <span className="mt-2 block text-[11px] leading-snug text-acero">{note}</span>
    </button>
  )
}

export function Dashboard({ products = [], loans = [], sales = [], orders = [], vales = [], cierres = [], loading = false, onRefresh }) {
  const navigate = useNavigate()
  const [filtro, setFiltro] = useState('todas')
  const [abierta, setAbierta] = useState(null)
  const hoy = isoDate(startOfToday())
  const datos = useMemo(() => buildAlertas({ loans, sales, orders, products }), [loans, sales, orders, products])
  const visibles = useMemo(
    () => (filtro === 'todas' ? datos.alertas : datos.alertas.filter((alerta) => alerta.categoria === filtro)),
    [datos.alertas, filtro],
  )

  const criticas = datos.alertas.filter((alerta) => alerta.tono === 'red').length
  const atencion = datos.alertas.length - criticas
  const fisePendientes = vales.filter((vale) => vale.estado === 'pendiente')
  const cierresPendientes = cierres.filter((cierre) => cierre.estado === 'PENDIENTE')
  const cierreHoy = cierres.find((cierre) => cierre.fecha === hoy) || null

  function cambiarFiltro(id) {
    setFiltro(id)
    setAbierta(null)
  }

  function jumpTo(categoria) {
    cambiarFiltro(categoria)
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    window.requestAnimationFrame(() => {
      document.getElementById('alertas')?.scrollIntoView({
        behavior: reduce ? 'auto' : 'smooth',
        block: 'start',
      })
    })
  }

  const kpis = [
    {
      id: 'prestamos',
      icon: ArrowLeftRight,
      label: 'Préstamos vencidos',
      value: number(datos.resumen.prestamosVencidos),
      note: `${number(datos.resumen.balonesVencidos)} balones por recuperar`,
      tono: 'red',
    },
    {
      id: 'fiados',
      icon: HandCoins,
      label: 'Fiados vencidos',
      value: money(datos.resumen.montoVencido),
      note: `${number(datos.resumen.fiadosVencidos)} ventas con atraso`,
      tono: 'red',
    },
    {
      id: 'pedidos',
      icon: ClipboardX,
      label: 'Pedidos no entregados',
      value: number(datos.resumen.pedidosNoEntregados),
      note: `${number(datos.resumen.pedidosPendientes)} pendientes de días anteriores`,
      tono: 'amber',
    },
    {
      id: 'stock',
      icon: Boxes,
      label: 'Stock bajo',
      value: number(datos.resumen.stockBajo),
      note: `${STOCK_MINIMO} llenos o menos por producto (RN-21)`,
      tono: 'amber',
    },
  ]

  return (
    <div className="pb-12">
      <header className="flex flex-col gap-5 border-b border-linea pb-6 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow">Panel del dueño</span>
            <span className="h-1 w-1 rounded-full bg-flame" aria-hidden="true" />
            <span className="text-xs text-acero">{longDate(startOfToday())}</span>
          </div>
          <h1 className="mt-2 font-display text-[38px] font-bold leading-[0.95] tracking-[-0.045em] text-tinta sm:text-5xl">
            Dashboard
          </h1>
          <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-acero">
            {datos.resumen.porCobrar > 0
              ? `${money(datos.resumen.porCobrar)} por cobrar. `
              : 'Sin saldos por cobrar. '}
            Empieza por lo que ya venció o quedó sin resolver.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          aria-busy={loading}
          className="btn-secondary w-full shrink-0 xl:w-auto"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          {loading ? 'Actualizando…' : 'Actualizar datos'}
        </button>
      </header>

      {!loading && datos.alertas.length > 0 ? (
        <div
          className="mt-5 flex flex-col gap-3 rounded-[3px] border border-flame/30 border-l-[3px] border-l-flame bg-flame/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          aria-live="polite"
        >
          <div className="flex gap-3">
            <Siren className="mt-0.5 h-5 w-5 shrink-0 text-flame" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-flame-dark">
                {criticas} {criticas === 1 ? 'alerta crítica' : 'alertas críticas'} y {atencion}{' '}
                {atencion === 1 ? 'pendiente' : 'pendientes'} de atención
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-flame-dark/90">
                Préstamos y fiados vencidos, pedidos sin resolver y balones por reponer.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => jumpTo('todas')}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[3px] border border-flame/30 bg-papel px-3 text-xs font-semibold text-flame transition-colors hover:bg-flame/10"
          >
            Revisar alertas
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {!loading && datos.alertas.length === 0 ? (
        <div className="mt-5 flex items-center gap-3 rounded-[3px] border border-pino/20 bg-pino-soft px-4 py-3">
          <CheckCircle2 className="h-5 w-5 shrink-0 text-pino" aria-hidden="true" />
          <p className="text-sm font-semibold text-pino">
            Sin alertas: no hay vencimientos, pedidos sin resolver ni stock bajo el mínimo.
          </p>
        </div>
      ) : null}

      <section aria-label="Indicadores del día" className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {kpis.map((kpi) => (
          <KpiCard
            key={kpi.id}
            {...kpi}
            active={filtro === kpi.id}
            loading={loading}
            onClick={() => jumpTo(kpi.id)}
          />
        ))}
      </section>

      <section aria-label="Gráficos interactivos" className="mt-6 grid gap-3 lg:grid-cols-3" aria-busy={loading}>
        <CobranzaChart data={datos.cobranza} onSelectCategoria={jumpTo} loading={loading} />
        <PedidosChart data={datos.pedidos} onSelectCategoria={jumpTo} loading={loading} />
        <StockChart
          productos={datos.stockSeries}
          onSelectCategoria={jumpTo}
          onOpenInventario={() => navigate('/inventario')}
          loading={loading}
        />
      </section>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start xl:gap-8">
        <section id="alertas" aria-labelledby="titulo-alertas" className="min-w-0 scroll-mt-24">
          <div className="flex flex-wrap items-end justify-between gap-2 border-b border-linea pb-3">
            <div>
              <h2 id="titulo-alertas" className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">
                Alertas
              </h2>
              <p className="mt-0.5 text-xs text-acero">
                Ordenadas por urgencia · toca una fila para ver el detalle
              </p>
            </div>
            <p className="text-xs text-acero" aria-live="polite">
              {loading ? 'Cargando…' : `${visibles.length} ${visibles.length === 1 ? 'alerta' : 'alertas'}`}
            </p>
          </div>

          <AlertFilters value={filtro} onChange={cambiarFiltro} />

          <div
            id="lista-alertas"
            role="tabpanel"
            aria-labelledby={`filtro-${filtro}`}
            className="mt-3 overflow-hidden rounded-[3px] border border-linea bg-papel"
          >
            {loading ? (
              <p className="px-4 py-12 text-center text-sm text-acero">Cargando alertas…</p>
            ) : visibles.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-pino" aria-hidden="true" />
                <p className="mt-3 font-display text-lg font-bold text-tinta">Sin alertas en este filtro</p>
                <p className="mt-1 text-sm leading-relaxed text-acero">
                  Las obligaciones vencidas y el stock bajo aparecerán aquí cuando existan.
                </p>
              </div>
            ) : (
              <ul>
                {visibles.map((alerta) => (
                  <AlertRow
                    key={alerta.id}
                    alerta={alerta}
                    abierta={abierta === alerta.id}
                    onToggle={() => setAbierta((actual) => (actual === alerta.id ? null : alerta.id))}
                  />
                ))}
              </ul>
            )}
          </div>
        </section>

        <aside className="min-w-0 space-y-4 xl:sticky xl:top-8">
          <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
            <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-tinta">
                <Boxes className="h-4 w-4 text-acero" aria-hidden="true" /> Inventario crítico
              </h2>
              <Badge tone={datos.bajos.length ? 'amber' : 'green'}>{datos.bajos.length}</Badge>
            </div>
            {datos.bajos.length === 0 ? (
              <p className="px-4 py-6 text-center text-xs leading-relaxed text-acero">
                Ningún producto tiene {STOCK_MINIMO} llenos o menos.
              </p>
            ) : (
              <ul className="divide-y divide-linea">
                {datos.bajos.slice(0, 5).map((alerta) => (
                  <li key={alerta.id} className="flex items-center gap-3 px-4 py-3">
                    <CylinderGlyph className="h-6 w-4 shrink-0 text-lpg" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-tinta">{alerta.titulo}</p>
                      <p className="truncate text-[11px] text-acero">{alerta.detalle}</p>
                    </div>
                    <Badge tone={alerta.tono}>{alerta.valor}</Badge>
                  </li>
                ))}
              </ul>
            )}
            <div className="border-t border-linea px-4 py-2.5">
              <button
                type="button"
                onClick={() => navigate('/inventario')}
                className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-lpg-dark hover:text-lpg"
              >
                Abrir panel de inventario
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </section>

          <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
            <div className="border-b border-linea px-4 py-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-tinta">
                <ClipboardList className="h-4 w-4 text-acero" aria-hidden="true" /> Conciliación del dueño
              </h2>
            </div>
            <ul className="divide-y divide-linea">
              <li className="flex items-center gap-3 px-4 py-3">
                <Ticket className="h-4 w-4 shrink-0 text-brass" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-tinta">Vales FISE pendientes</p>
                  <p className="text-[11px] text-acero">{money(vales.filter((vale) => vale.estado === 'pendiente').reduce((total, vale) => total + num(vale.monto), 0))}</p>
                </div>
                <Badge tone={fisePendientes.length ? 'amber' : 'green'}>{fisePendientes.length}</Badge>
              </li>
              <li className="flex items-center gap-3 px-4 py-3">
                <ClipboardList className="h-4 w-4 shrink-0 text-brass" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-tinta">Cierres por conciliar</p>
                  <p className="text-[11px] text-acero">Efectivo rendido por repartidores</p>
                </div>
                <Badge tone={cierresPendientes.length ? 'amber' : 'green'}>{cierresPendientes.length}</Badge>
              </li>
              <li className="flex items-center gap-3 px-4 py-3">
                <Clock className="h-4 w-4 shrink-0 text-acero" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-tinta">Cierre de hoy</p>
                  <p className="text-[11px] text-acero">
                    {cierreHoy ? `Efectivo ${money(cierreHoy.totalEfectivo)}` : 'Sin cierre registrado'}
                  </p>
                </div>
                {cierreHoy ? (
                  <Badge tone={cierreHoy.estado === 'CONCILIADO' ? 'green' : 'amber'} dot>
                    {cierreHoy.estado === 'CONCILIADO' ? 'Conciliado' : 'Pendiente'}
                  </Badge>
                ) : null}
              </li>
            </ul>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-linea px-4 py-2.5">
              <button
                type="button"
                onClick={() => navigate('/fise')}
                className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-lpg-dark hover:text-lpg"
              >
                Bandeja FISE
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/ruta')}
                className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-lpg-dark hover:text-lpg"
              >
                Caja y ruta
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </section>

          {datos.resumen.porCobrar > 0 ? (
            <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-acero">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brass" aria-hidden="true" />
              El saldo total por cobrar incluye ventas al día; las alertas solo muestran las que
              superaron su fecha límite (7 días si no se pactó una).
            </p>
          ) : null}
        </aside>
      </div>
    </div>
  )
}
