import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Banknote,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  MapPin,
  PackageCheck,
  PackageX,
  Plus,
  Smartphone,
  Ticket,
  TriangleAlert,
  Wallet,
  X,
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { Tabs } from '../components/Tabs'
import { DeliveryModal } from '../components/DeliveryModal'
import { QuickOrderModal } from '../components/QuickOrderModal'
import { DELIVERY_REASONS, FISE_VALOR } from '../lib/constantes'
import { longDate, shortDate, startOfToday } from '../lib/dates'
import { initials, money } from '../lib/format'

const PAYMENT_TONE = {
  Pagada: 'green',
  'Pago parcial': 'amber',
  Fiado: 'red',
}

function NotDeliveredModal({ order, onClose, onConfirm }) {
  const [reason, setReason] = useState('')
  const [other, setOther] = useState('')
  const isOther = reason === 'Otro motivo'
  const finalReason = isOther ? other.trim() : reason
  const canSave = Boolean(finalReason)

  return (
    <Modal
      open
      onClose={onClose}
      title="Pedido no entregado"
      description={`${order.cliente}, ${order.direccion}`}
      size="sm"
    >
      <div className="p-4 sm:p-5">
        <p className="text-sm font-semibold text-tinta">¿Qué pasó?</p>
        <div className="mt-3 space-y-2" role="radiogroup" aria-label="Motivo de no entrega">
          {[...DELIVERY_REASONS, 'Otro motivo'].map((option) => {
            const active = reason === option
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setReason(option)}
                className={`flex min-h-12 w-full items-center gap-3 rounded-[3px] border px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'border-flame bg-flame/5 text-tinta ring-2 ring-flame/10'
                    : 'border-linea bg-papel text-acero hover:border-acero/40'
                }`}
              >
                <span
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border ${
                    active ? 'border-flame bg-flame text-white' : 'border-linea bg-hueso'
                  }`}
                >
                  {active ? <Check className="h-3 w-3" /> : null}
                </span>
                {option}
              </button>
            )
          })}
        </div>
        {isOther ? (
          <div className="mt-3">
            <label htmlFor="otro-motivo" className="field-label">
              Escribe el motivo
            </label>
            <input
              id="otro-motivo"
              type="text"
              value={other}
              onChange={(event) => setOther(event.target.value)}
              placeholder="Ej. la calle estaba bloqueada"
              className="field-control"
              autoFocus
            />
          </div>
        ) : null}
      </div>
      <div className="sticky bottom-0 border-t border-linea bg-hueso/95 px-4 py-4 backdrop-blur sm:px-5">
        <button type="button" disabled={!canSave} onClick={() => onConfirm(finalReason)} className="btn-primary h-14 w-full">
          Marcar no entregado
        </button>
        <p className="mt-2 text-center text-[11px] text-acero">El pedido quedará fuera de la ruta activa.</p>
      </div>
    </Modal>
  )
}

function summarize(orders) {
  const delivered = orders.filter((order) => order.estado === 'entregado' && order.pago)
  const cash = delivered.reduce((sum, order) => sum + Number(order.pago.efectivo || 0), 0)
  const yape = delivered.reduce((sum, order) => sum + Number(order.pago.yape || 0), 0)
  const vales = delivered.reduce((sum, order) => sum + Number(order.pago.vales || 0), 0)
  const fiado = delivered.reduce((sum, order) => sum + Number(order.pago.saldo || 0), 0)
  const empties = delivered.reduce(
    (sum, order) => sum + (order.pago.vacio ? Number(order.cantidad || 0) : 0),
    0,
  )
  return { cash, yape, vales, fiado, empties }
}

function Stat({ label, value, tone = 'default' }) {
  return (
    <div>
      <dt className="text-xs text-acero">{label}</dt>
      <dd
        className={`mt-1 font-semibold tabular-nums ${
          tone === 'flame' ? 'text-flame' : tone === 'brass' ? 'text-brass' : 'text-tinta'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}

export function RouteToday({
  orders,
  cierre,
  products = [],
  clients = [],
  loading,
  submitting,
  canConciliar,
  puedeCrearCierre = false,
  puedeCrearPedido = false,
  repartidorNombre = 'Luis Chávez',
  onSaveDelivery,
  onFailDelivery,
  onReopen,
  onCreatePedido,
  onCreateCierre,
}) {
  const navigate = useNavigate()
  const [filter, setFilter] = useState('pendiente')
  const [deliveryOrder, setDeliveryOrder] = useState(null)
  const [failingOrder, setFailingOrder] = useState(null)
  const [quickOrderOpen, setQuickOrderOpen] = useState(false)

  const summary = useMemo(() => summarize(orders), [orders])
  const counts = useMemo(
    () => ({
      pendiente: orders.filter((order) => order.estado === 'pendiente').length,
      entregado: orders.filter((order) => order.estado === 'entregado').length,
      'no-entregado': orders.filter((order) => order.estado === 'no-entregado').length,
    }),
    [orders],
  )
  const filtered = orders.filter((order) => order.estado === filter)
  const deliveredCount = counts.entregado

  const tabs = [
    { id: 'pendiente', label: 'Por entregar', count: counts.pendiente },
    { id: 'entregado', label: 'Completadas', count: counts.entregado },
    { id: 'no-entregado', label: 'No entregadas', count: counts['no-entregado'] },
  ]

  async function handleSave(payload, options) {
    const orderId = deliveryOrder.id
    const data = await onSaveDelivery(orderId, payload, options)
    // Si falla la petición, el modal sigue abierto con el mismo UUID para reintentar.
    if (data) setDeliveryOrder(null)
  }

  return (
    <>
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_336px] xl:items-start xl:gap-10">
        <div className="min-w-0">
          <header className="border-b border-linea pb-6">
            <p className="text-sm font-medium text-acero">{longDate(startOfToday())}</p>
            <h1 className="mt-1 font-display text-[38px] font-bold leading-[0.95] tracking-[-0.045em] text-tinta sm:text-5xl">
              Mi ruta de hoy
            </h1>
            <p className="mt-3 max-w-[52ch] text-sm leading-relaxed text-acero">
              Toca un pedido para registrar la entrega, el vacío y el pago. Todo queda listo para el cierre de caja.
            </p>
            {puedeCrearPedido ? (
              <button
                type="button"
                onClick={() => setQuickOrderOpen(true)}
                className="btn-secondary mt-4 h-12 w-full text-sm sm:w-auto"
              >
                <Plus className="h-4 w-4" /> Pedido al paso
              </button>
            ) : null}
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-acero">
              <span className="inline-flex items-center gap-1.5">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-tinta text-[10px] font-bold text-hueso">
                  {initials(repartidorNombre)}
                </span>
                {repartidorNombre}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock3 className="h-3.5 w-3.5" />
                Turno mañana
              </span>
            </div>
          </header>

          <section aria-labelledby="avance-ruta" className="border-b border-linea py-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 id="avance-ruta" className="text-sm font-medium text-acero">
                  Avance de ruta
                </h2>
                <p className="mt-1 font-display text-2xl font-bold tracking-[-0.02em] text-tinta">
                  {deliveredCount} de {orders.length} entregas
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm text-acero">Por visitar</p>
                <p className="font-display text-2xl font-bold text-tinta">{counts.pendiente}</p>
              </div>
            </div>

            <div
              className="mt-4 flex gap-1.5"
              role="img"
              aria-label={`${deliveredCount} entregadas, ${counts.pendiente} pendientes, ${counts['no-entregado']} no entregadas`}
            >
              {orders.map((order) => (
                <span
                  key={order.id}
                  className={`h-2.5 flex-1 ${
                    order.estado === 'entregado'
                      ? 'bg-lpg'
                      : order.estado === 'no-entregado'
                        ? 'bg-flame'
                        : 'bg-linea'
                  }`}
                />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-acero">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 bg-lpg" /> Entregado
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 bg-linea" /> Pendiente
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 bg-flame" /> No entregado
              </span>
            </div>

            <dl className="mt-5 grid grid-cols-3 divide-x divide-linea rounded-[3px] border border-linea bg-papel xl:hidden">
              <div className="px-2.5 py-3">
                <dt className="text-[10px] leading-snug text-acero">Cobrado</dt>
                <dd className="mt-1 font-display text-lg font-bold tabular-nums text-tinta">
                  {money(summary.cash + summary.yape)}
                </dd>
              </div>
              <div className="px-2.5 py-3">
                <dt className="text-[10px] leading-snug text-brass">FISE por conciliar</dt>
                <dd className="mt-1 font-display text-lg font-bold tabular-nums text-brass">
                  {money(summary.vales * FISE_VALOR)}
                </dd>
              </div>
              <div className="px-2.5 py-3">
                <dt className="text-[10px] leading-snug text-acero">Por cobrar</dt>
                <dd className="mt-1 font-display text-lg font-bold tabular-nums text-flame">{money(summary.fiado)}</dd>
              </div>
            </dl>
          </section>

          <Tabs
            idPrefix="ruta"
            items={tabs}
            value={filter}
            onChange={setFilter}
            label="Estado de los pedidos"
            className="mt-5 flex gap-1 overflow-x-auto border-b border-linea"
          />

          {loading ? <p className="mt-4 text-sm text-acero">Cargando pedidos de hoy…</p> : null}

          <div
            id="ruta-panel"
            role="tabpanel"
            aria-labelledby={`ruta-tab-${filter}`}
            className="mt-4 space-y-3"
          >
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-[3px] border border-dashed border-linea bg-papel px-6 py-14 text-center">
                <CheckCircle2 className="h-8 w-8 text-pino" />
                <p className="mt-3 font-display text-lg font-bold text-tinta">
                  {filter === 'pendiente' ? 'Ruta completa' : 'Nada por aquí'}
                </p>
                <p className="mt-1 max-w-[36ch] text-sm leading-relaxed text-acero">
                  {filter === 'pendiente'
                    ? 'No quedan pedidos pendientes. Revisa las completadas o el cierre de caja.'
                    : 'Cuando haya pedidos en este estado aparecerán aquí.'}
                </p>
              </div>
            ) : (
              filtered.map((order) => {
                const pending = order.estado === 'pendiente'
                return (
                  <article key={order.id} className="overflow-hidden rounded-[3px] border border-linea bg-papel">
                    <div className="flex">
                      <div className="flex w-12 shrink-0 flex-col items-center border-r border-linea py-4 sm:w-14">
                        <span className="font-display text-lg font-bold leading-none tabular-nums text-tinta">
                          {String(order.seq).padStart(2, '0')}
                        </span>
                        <span
                          className={`mt-2.5 grid h-6 w-6 place-items-center rounded-full ${
                            order.estado === 'entregado'
                              ? 'bg-lpg-soft text-lpg'
                              : order.estado === 'no-entregado'
                                ? 'bg-flame/10 text-flame'
                                : 'bg-neblina text-acero'
                          }`}
                        >
                          {order.estado === 'entregado' ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : order.estado === 'no-entregado' ? (
                            <X className="h-3.5 w-3.5" />
                          ) : (
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          )}
                        </span>
                      </div>

                      <div className="min-w-0 flex-1 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <h2 className="text-[17px] font-semibold leading-tight text-tinta">{order.cliente}</h2>
                            <p className="mt-1.5 flex items-start gap-1.5 text-sm leading-snug text-acero">
                              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{order.direccion}</span>
                            </p>
                            <p className="mt-1 pl-5 text-xs leading-snug text-acero">{order.referencia}</p>
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="font-display text-lg font-bold tabular-nums leading-none text-tinta">
                              {money(order.total)}
                            </p>
                            <p className="mt-1.5 text-[11px] leading-tight text-acero">
                              {order.cantidad} × {order.productoNombre}
                            </p>
                          </div>
                        </div>

                        {pending ? (
                          <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
                            <button
                              type="button"
                              onClick={() => setDeliveryOrder(order)}
                              className="btn-primary h-12"
                            >
                              <Check className="h-4 w-4" />
                              Entregar
                            </button>
                            <button
                              type="button"
                              onClick={() => setFailingOrder(order)}
                              className="inline-flex min-h-12 items-center justify-center gap-1.5 rounded-[3px] border border-linea bg-hueso px-3 text-sm font-semibold text-acero transition-colors hover:border-flame/30 hover:text-flame"
                            >
                              <X className="h-4 w-4" />
                              No entregado
                            </button>
                          </div>
                        ) : order.estado === 'entregado' ? (
                          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-linea pt-3">
                            <Badge tone={PAYMENT_TONE[order.pago?.estado] || 'green'} dot>
                              {order.pago?.estado}
                            </Badge>
                            <span className="inline-flex items-center gap-1 text-xs text-acero">
                              {order.pago?.vacio ? (
                                <>
                                  <PackageCheck className="h-3.5 w-3.5" /> Vacío recogido
                                </>
                              ) : (
                                <>
                                  <PackageX className="h-3.5 w-3.5" /> Sin vacío
                                </>
                              )}
                            </span>
                            {order.pago?.vales > 0 ? (
                              <span className="inline-flex items-center gap-1 text-xs text-brass">
                                <Ticket className="h-3.5 w-3.5" /> {order.pago.vales} FISE
                              </span>
                            ) : null}
                            {order.pago?.saldo > 0 ? (
                              <span className="text-xs font-semibold text-flame">
                                Saldo {money(order.pago.saldo)}
                              </span>
                            ) : null}
                            {order.pago?.vacio === false ? (
                              <span className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-brass">
                                <PackageX className="h-3.5 w-3.5" />
                                {order.prestamoRegistrado ? 'Préstamo registrado' : 'Sin vacío'}
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <div className="mt-4 border-t border-linea pt-3">
                            <p className="flex items-start gap-1.5 text-xs leading-relaxed text-flame">
                              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                              <span>{order.motivoNoEntrega}</span>
                            </p>
                            <button
                              type="button"
                              onClick={() => onReopen(order.id)}
                              className="btn-quiet mt-1 -ml-3 min-h-11 text-xs"
                            >
                              Volver a pendientes
                              <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })
            )}
          </div>
        </div>

        <aside className="hidden xl:block">
          <div className="sticky top-8">
            <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
              <div className="flex items-center justify-between gap-3 border-b border-linea px-5 py-4">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">Cierre de caja</h2>
                  <p className="mt-0.5 text-xs text-acero">Se rinde al dueño al terminar la ruta.</p>
                </div>
                <Badge tone={cierre?.estado === 'CONCILIADO' ? 'green' : 'blue'} dot>
                  {cierre?.estado === 'CONCILIADO' ? 'Conciliado' : 'En ruta'}
                </Badge>
              </div>

              <dl className="space-y-3.5 px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-sm text-acero">
                    <Banknote className="h-4 w-4" /> Efectivo
                  </dt>
                  <dd className="text-sm font-semibold tabular-nums text-tinta">{money(summary.cash)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-sm text-acero">
                    <Smartphone className="h-4 w-4" /> Yape
                  </dt>
                  <dd className="text-sm font-semibold tabular-nums text-tinta">{money(summary.yape)}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-sm text-acero">
                    <Ticket className="h-4 w-4" /> Vales FISE
                  </dt>
                  <dd className="text-right text-sm font-semibold tabular-nums text-brass">
                    {summary.vales} <span className="font-normal text-acero">vales, {money(summary.vales * FISE_VALOR)}</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="flex items-center gap-2 text-sm text-acero">
                    <Wallet className="h-4 w-4" /> Fiado
                  </dt>
                  <dd className={`text-sm font-semibold tabular-nums ${summary.fiado ? 'text-flame' : 'text-tinta'}`}>
                    {money(summary.fiado)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-linea pt-3.5">
                  <dt className="flex items-center gap-2 text-sm text-acero">
                    <PackageCheck className="h-4 w-4" /> Vacíos recogidos
                  </dt>
                  <dd className="text-sm font-semibold tabular-nums text-tinta">{summary.empties}</dd>
                </div>
              </dl>

              <div className="border-t border-linea bg-hueso px-5 py-4">
                <p className="text-xs font-medium text-acero">Efectivo a rendir</p>
                <p className="mt-1 font-display text-[40px] font-bold leading-none tracking-[-0.04em] tabular-nums text-tinta">
                  {money(summary.cash)}
                </p>
                <p className="mt-2 text-[11px] leading-relaxed text-acero">
                  Yape y vales se cuadran en oficina. Los vales quedan pendientes hasta el SMS del dueño.
                </p>
              </div>
            </section>

            <div className="mt-4 flex gap-2.5 border-l-2 border-brass bg-brass-soft/70 px-3.5 py-3 text-brass">
              <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="text-[11px] leading-relaxed">
                Si no recoges el vacío, el préstamo se registra automáticamente con la venta. No descuentes los llenos dos veces.
              </p>
            </div>

            <div className="mt-4 border-t border-linea pt-4">
              {cierre ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs font-semibold text-tinta">
                      Cierre del {shortDate(cierre.fecha)}
                    </p>
                    <Badge tone={cierre.estado === 'CONCILIADO' ? 'green' : 'amber'} dot>
                      {cierre.estado === 'CONCILIADO' ? 'Conciliado' : 'Pendiente'}
                    </Badge>
                  </div>
                  <dl className="mt-2 space-y-1 text-xs text-acero">
                    <div className="flex justify-between">
                      <dt>Efectivo entregado</dt>
                      <dd className="font-semibold tabular-nums text-tinta">{money(cierre.efectivoEntregado)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt>Diferencia</dt>
                      <dd className="font-semibold tabular-nums text-tinta">{money(cierre.diferencia)}</dd>
                    </div>
                  </dl>
                  {canConciliar && cierre.estado !== 'CONCILIADO' ? (
                    <button
                      type="button"
                      onClick={() => navigate('/cierres-caja')}
                      disabled={submitting}
                      className="btn-secondary mt-3 h-12 w-full text-sm"
                    >
                      Abrir conciliación de caja
                    </button>
                  ) : null}
                </>
              ) : puedeCrearCierre ? (
                <button
                  type="button"
                  onClick={onCreateCierre}
                  disabled={submitting || orders.length === 0}
                  className="btn-primary h-12 w-full text-sm"
                >
                  Registrar cierre de caja
                </button>
              ) : (
                <p className="rounded-[3px] border border-linea bg-hueso px-3 py-3 text-xs leading-relaxed text-acero">
                  El cierre lo registra el repartidor al terminar la ruta. El dueño solo lo concilia (RN-20).
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {deliveryOrder ? (
        <DeliveryModal
          order={deliveryOrder}
          onClose={() => setDeliveryOrder(null)}
          onSave={handleSave}
        />
      ) : null}

      {failingOrder ? (
        <NotDeliveredModal
          order={failingOrder}
          onClose={() => setFailingOrder(null)}
          onConfirm={(reason) => {
            onFailDelivery(failingOrder.id, reason)
            setFailingOrder(null)
          }}
        />
      ) : null}

      {quickOrderOpen ? (
        <QuickOrderModal
          products={products}
          clients={clients}
          submitting={submitting}
          onClose={() => setQuickOrderOpen(false)}
          onSave={onCreatePedido}
        />
      ) : null}
    </>
  )
}
