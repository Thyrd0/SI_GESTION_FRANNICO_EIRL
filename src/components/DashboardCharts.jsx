import { useState } from 'react'
import { ArrowUpRight, CircleDollarSign, ClipboardList, PackageSearch } from 'lucide-react'
import { money, number } from '../lib/format'
import { useSpring } from '../lib/motion'

// Paleta del sistema industrial: superficies planas y tokens existentes.
const PALETA = {
  pino: { bar: 'bg-pino', ring: 'stroke-pino', text: 'text-pino' },
  flame: { bar: 'bg-flame', ring: 'stroke-flame', text: 'text-flame' },
  brass: { bar: 'bg-brass', ring: 'stroke-brass', text: 'text-brass' },
  lpg: { bar: 'bg-lpg', ring: 'stroke-lpg', text: 'text-lpg-dark' },
  acero: { bar: 'bg-acero', ring: 'stroke-acero', text: 'text-acero' },
}

const RADIO = 42
const CIRCUNFERENCIA = 2 * Math.PI * RADIO

const num = (value) => Number(value || 0)
const pct = (value, total) => (total > 0 ? (num(value) / num(total)) * 100 : 0)

export function ChartCard({ id, eyebrow, title, icon: Icon, loading = false, children }) {
  return (
    <section
      aria-labelledby={`chart-${id}`}
      aria-busy={loading}
      className="flex min-h-[312px] flex-col overflow-hidden rounded-[3px] border border-linea bg-papel"
    >
      <div className="flex items-start justify-between gap-3 border-b border-linea px-4 py-3">
        <div className="min-w-0">
          <p className="eyebrow">{eyebrow}</p>
          <h2
            id={`chart-${id}`}
            className="mt-1 truncate font-display text-lg font-bold tracking-[-0.02em] text-tinta"
          >
            {title}
          </h2>
        </div>
        <Icon className="h-4 w-4 shrink-0 text-acero" aria-hidden="true" />
      </div>
      <div className="flex flex-1 flex-col p-4">
        {loading ? (
          <p className="m-auto text-xs text-acero">Cargando gráfico…</p>
        ) : (
          children
        )}
      </div>
    </section>
  )
}

function AnimatedPiece({ percent, tone, active = true }) {
  const width = useSpring(Math.max(0, Math.min(100, percent)), {
    response: 0.45,
    damping: 1,
    initial: 0,
  })

  return (
    <span
      aria-hidden="true"
      className={`block h-full ${PALETA[tone].bar} ${active ? 'opacity-100' : 'opacity-70'}`}
      style={{ width: `${width}%` }}
    />
  )
}

function ChartDetail({ segment, total, formatValue = number }) {
  return (
    <div className="mt-auto border-t border-linea pt-3" aria-live="polite">
      <div className="flex items-baseline justify-between gap-2">
        <p className={`text-xs font-semibold ${PALETA[segment.tone].text}`}>{segment.label}</p>
        <p className="text-[11px] text-acero">{Math.round(pct(segment.value, total))}% del total</p>
      </div>
      <p className="mt-1 font-display text-2xl font-bold leading-none tracking-[-0.03em] tabular-nums text-tinta">
        {formatValue(segment.value)}
      </p>
      {segment.note ? (
        <p className="mt-1.5 text-[11px] leading-snug text-acero">{segment.note}</p>
      ) : null}
      {segment.actionLabel ? (
        <button
          type="button"
          onClick={segment.onAction}
          className="mt-2 inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-lpg-dark hover:text-lpg"
        >
          {segment.actionLabel}
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  )
}

function LegendButton({ segment, total, active, onSelect, formatValue }) {
  return (
    <button
      type="button"
      onClick={() => onSelect(segment.id)}
      aria-pressed={active}
      className={`flex min-h-11 w-full items-center gap-2 rounded-[3px] border px-2.5 text-left transition-colors ${
        active ? 'border-linea bg-hueso' : 'border-transparent hover:bg-hueso/60'
      }`}
    >
      <span className={`h-2.5 w-2.5 shrink-0 rounded-[1px] ${PALETA[segment.tone].bar}`} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-tinta">{segment.label}</span>
        <span className="block text-[10px] text-acero">
          {Math.round(pct(segment.value, total))}% del total
        </span>
      </span>
      <span className="shrink-0 font-display text-sm font-bold tabular-nums text-tinta">
        {formatValue(segment.value)}
      </span>
    </button>
  )
}

function RingArc({ arc, active }) {
  const length = useSpring(arc.length, { response: 0.45, damping: 1, initial: 0 })
  const offset = useSpring(arc.offset, { response: 0.45, damping: 1, initial: 0 })

  return (
    <circle
      cx="50"
      cy="50"
      r={RADIO}
      fill="none"
      strokeWidth={active ? 10 : 8}
      strokeDasharray={`${Math.max(0, length)} ${CIRCUNFERENCIA}`}
      strokeDashoffset={offset}
      className={`${PALETA[arc.tone].ring} transition-[stroke-width,opacity] duration-200 ${
        active ? 'opacity-100' : 'opacity-55'
      }`}
    />
  )
}

export function CobranzaChart({ data, onSelectCategoria, loading = false }) {
  const segmentos = data?.segmentos || []
  const total = num(data?.total)
  const [seleccionado, setSeleccionado] = useState('vencido')
  let cursor = 0
  const arcos = segmentos.map((segmento) => {
    const longitud = (pct(segmento.value, total) / 100) * CIRCUNFERENCIA
    const arco = { ...segmento, length: longitud, offset: -cursor }
    cursor += longitud
    return arco
  })
  const actual = segmentos.find((segmento) => segmento.id === seleccionado) || segmentos[0]
  const actualConAccion =
    actual?.id === 'vencido'
      ? { ...actual, actionLabel: 'Ver fiados vencidos', onAction: () => onSelectCategoria('fiados') }
      : actual

  return (
    <ChartCard
      id="cobranza"
      eyebrow="Estado de cobranza"
      title="Cobros y saldos"
      icon={CircleDollarSign}
      loading={loading}
    >
      {segmentos.length === 0 || total === 0 ? (
        <p className="m-auto text-center text-xs leading-relaxed text-acero">
          No hay ventas registradas para mostrar la distribución de cobros.
        </p>
      ) : (
        <>
          <div className="relative mx-auto h-[132px] w-[132px] shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="50" cy="50" r={RADIO} fill="none" strokeWidth="8" className="stroke-neblina" />
              {arcos.map((arco) => (
                <RingArc key={arco.id} arc={arco} active={arco.id === seleccionado} />
              ))}
            </svg>
            <div className="absolute inset-0 grid place-items-center text-center">
              <div>
                <p className="font-display text-2xl font-bold leading-none tracking-[-0.03em] tabular-nums text-tinta">
                  {Math.round(pct(actual.value, total))}%
                </p>
                <p className="mt-1 text-[9px] font-bold uppercase tracking-[0.08em] text-acero">
                  {actual.label}
                </p>
              </div>
            </div>
          </div>
          <div role="group" aria-label="Partes de la cobranza" className="mt-3 space-y-1">
            {segmentos.map((segmento) => (
              <LegendButton
                key={segmento.id}
                segment={segmento}
                total={total}
                active={segmento.id === seleccionado}
                onSelect={setSeleccionado}
                formatValue={money}
              />
            ))}
          </div>
          <ChartDetail segment={actualConAccion} total={total} formatValue={money} />
        </>
      )}
    </ChartCard>
  )
}

export function PedidosChart({ data, onSelectCategoria, loading = false }) {
  const segmentos = data?.segmentos || []
  const total = num(data?.total)
  const [seleccionado, setSeleccionado] = useState('noEntregado')
  const actual = segmentos.find((segmento) => segmento.id === seleccionado) || segmentos[0]
  const actualConAccion = actual
    ? {
        ...actual,
        actionLabel:
          actual.id === 'noEntregado'
            ? 'Ver pedidos no entregados'
            : actual.id === 'pendiente'
              ? 'Ver pedidos pendientes'
              : undefined,
        onAction: actual.id === 'entregado' ? undefined : () => onSelectCategoria('pedidos'),
      }
    : actual

  return (
    <ChartCard id="pedidos" eyebrow="Reparto" title="Estado de pedidos" icon={ClipboardList} loading={loading}>
      {total === 0 ? (
        <p className="m-auto text-center text-xs leading-relaxed text-acero">
          No hay pedidos registrados para mostrar su estado.
        </p>
      ) : (
        <>
          <div className="flex h-3 w-full overflow-hidden rounded-[3px] bg-neblina" aria-hidden="true">
            {segmentos.map((segmento) => (
              <AnimatedPiece
                key={segmento.id}
                percent={pct(segmento.value, total)}
                tone={segmento.tone}
                active={segmento.id === seleccionado}
              />
            ))}
          </div>
          <div role="group" aria-label="Estados de los pedidos" className="mt-3 space-y-1">
            {segmentos.map((segmento) => (
              <LegendButton
                key={segmento.id}
                segment={segmento}
                total={total}
                active={segmento.id === seleccionado}
                onSelect={setSeleccionado}
                formatValue={number}
              />
            ))}
          </div>
          <ChartDetail segment={actualConAccion} total={total} formatValue={number} />
        </>
      )}
    </ChartCard>
  )
}

export function StockChart({ productos = [], onSelectCategoria, onOpenInventario, loading = false }) {
  const [seleccionado, setSeleccionado] = useState(productos[0]?.id ?? null)
  const maximo = Math.max(1, ...productos.map((producto) => num(producto.total)))
  const actual = productos.find((producto) => producto.id === seleccionado) || productos[0]

  return (
    <ChartCard
      id="stock"
      eyebrow="Existencias"
      title="Balones por producto"
      icon={PackageSearch}
      loading={loading}
    >
      {productos.length === 0 ? (
        <p className="m-auto text-center text-xs leading-relaxed text-acero">
          No hay productos activos para mostrar el inventario.
        </p>
      ) : (
        <>
          <div className="space-y-1">
            {productos.map((producto) => (
              <button
                key={producto.id}
                type="button"
                onClick={() => setSeleccionado(producto.id)}
                aria-pressed={producto.id === actual?.id}
                className={`min-h-11 w-full rounded-[3px] border px-2 py-2 text-left transition-colors ${
                  producto.id === actual?.id ? 'border-linea bg-hueso' : 'border-transparent hover:bg-hueso/60'
                }`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-xs font-semibold text-tinta">{producto.nombre}</span>
                  <span
                    className={`shrink-0 text-[10px] font-bold uppercase tracking-[0.06em] ${
                      producto.bajo ? 'text-flame' : 'text-acero'
                    }`}
                  >
                    {producto.bajo ? 'Bajo mínimo' : `${num(producto.llenos)} llenos`}
                  </span>
                </span>
                <span className="mt-1.5 flex h-2 w-full overflow-hidden rounded-[3px] bg-neblina" aria-hidden="true">
                  <AnimatedPiece percent={pct(producto.llenos, maximo)} tone="lpg" />
                  <AnimatedPiece percent={pct(producto.vacios, maximo)} tone="brass" />
                  <AnimatedPiece percent={pct(producto.prestados, maximo)} tone="flame" />
                </span>
              </button>
            ))}
          </div>
          <div className="mt-auto border-t border-linea pt-3" aria-live="polite">
            <p className="truncate text-xs font-semibold text-tinta">{actual.nombre}</p>
            <dl className="mt-2 grid grid-cols-3 gap-2">
              {[
                { label: 'Llenos', value: actual.llenos, tone: 'lpg' },
                { label: 'Vacíos', value: actual.vacios, tone: 'brass' },
                { label: 'Prestados', value: actual.prestados, tone: 'flame' },
              ].map((item) => (
                <div key={item.label}>
                  <dt className="flex items-center gap-1 text-[10px] text-acero">
                    <span className={`h-1.5 w-1.5 rounded-[1px] ${PALETA[item.tone].bar}`} aria-hidden="true" />
                    {item.label}
                  </dt>
                  <dd className="mt-0.5 font-display text-base font-bold tabular-nums text-tinta">
                    {number(item.value)}
                  </dd>
                </div>
              ))}
            </dl>
            <button
              type="button"
              onClick={actual.bajo ? () => onSelectCategoria('stock') : onOpenInventario}
              className="mt-2 inline-flex min-h-10 items-center gap-1 text-xs font-semibold text-lpg-dark hover:text-lpg"
            >
              {actual.bajo ? 'Ver alertas de stock' : 'Abrir inventario'}
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </ChartCard>
  )
}
