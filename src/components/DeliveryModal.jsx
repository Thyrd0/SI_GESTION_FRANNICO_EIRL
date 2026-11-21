import { useMemo, useRef, useState } from 'react'
import { Banknote, Minus, PackageCheck, PackageX, Plus, Smartphone, Ticket, TriangleAlert, Wallet } from 'lucide-react'
import { Modal } from './Modal'
import { Badge } from './Badge'
import { FISE_VALOR } from '../lib/constantes'
import { money, moneyInput, parseMoney, saleState } from '../lib/format'

// randomUUID solo existe en contextos seguros; en celulares por HTTP caemos a getRandomValues.
function nuevoClientUuid() {
  if (typeof crypto === 'undefined') {
    return `entrega-${Date.now()}-${Math.random().toString(16).slice(2)}`
  }
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function MoneyField({ id, label, icon: Icon, value, onChange, onExact, exactLabel = 'Exacto' }) {
  return (
    <div className="px-4 py-4">
      <label htmlFor={id} className="flex items-center gap-2 text-sm font-semibold text-tinta">
        <Icon className="h-4 w-4 text-acero" />
        {label}
      </label>
      <div className="mt-2 flex gap-2">
        <div className="relative min-w-0 flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-acero">
            S/
          </span>
          <input
            id={id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={value}
            onChange={(event) => onChange(moneyInput(event.target.value))}
            placeholder="0.00"
            className="h-12 w-full rounded-[3px] border border-linea bg-hueso pl-9 pr-3 text-right text-lg font-semibold tabular-nums text-tinta placeholder:font-normal placeholder:text-acero focus:border-lpg focus:ring-2 focus:ring-lpg/20"
          />
        </div>
        {onExact ? (
          <button
            type="button"
            onClick={onExact}
            className="min-h-12 shrink-0 rounded-[3px] border border-linea bg-hueso px-3 text-sm font-semibold text-acero transition-colors hover:border-acero/50 hover:text-tinta"
          >
            {exactLabel}
          </button>
        ) : null}
      </div>
    </div>
  )
}

export function DeliveryModal({ order, onClose, onSave }) {
  const [vacio, setVacio] = useState(null)
  const [efectivo, setEfectivo] = useState('')
  const [yape, setYape] = useState('')
  const [vales, setVales] = useState(0)
  const [numeroOperacion, setNumeroOperacion] = useState('')
  const [clientUuid] = useState(nuevoClientUuid) // se genera al abrir el modal y se reutiliza en cada reintento
  const [saving, setSaving] = useState(false)
  const enviandoRef = useRef(false)

  const valesAmount = vales * FISE_VALOR
  const paid = parseMoney(efectivo) + parseMoney(yape) + valesAmount
  const state = useMemo(() => saleState(order.total, paid), [order.total, paid])
  const vuelto = Math.max(paid - order.total, 0)
  const fisePending = vales > 0
  const remaining = Math.max(order.total - parseMoney(yape) - valesAmount, 0)

  const payload = {
    client_uuid: clientUuid,
    efectivo: parseMoney(efectivo),
    yape: parseMoney(yape),
    vales,
    numeroOperacion: numeroOperacion.trim(),
    vacio,
    pagado: paid,
    saldo: state.balance,
    vuelto,
    estado: state.label,
  }

  function fillCash() {
    setEfectivo(remaining > 0 ? remaining.toFixed(2) : '')
  }

  async function submit(goToLoan = false) {
    if (vacio === null || saving || enviandoRef.current) return
    enviandoRef.current = true
    setSaving(true)
    try {
      await onSave(payload, { goToLoan })
    } finally {
      setSaving(false)
      enviandoRef.current = false
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Registrar entrega"
      description={`${order.cliente}, ${order.direccion}`}
      size="md"
    >
      <div className="border-b border-linea bg-papel px-4 py-4 sm:px-5">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-acero">Total del pedido</p>
            <p className="mt-1 font-display text-3xl font-bold tracking-[-0.02em] text-tinta">{money(order.total)}</p>
          </div>
          <div className="text-right text-xs text-acero">
            <p className="font-semibold text-tinta">{order.cantidad} balón(es)</p>
            <p className="mt-1">{order.productoNombre}</p>
          </div>
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        <section>
          <h3 className="text-sm font-semibold text-tinta">¿Recogiste el vacío?</h3>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setVacio(true)}
              aria-pressed={vacio === true}
              className={`flex min-h-[76px] flex-col items-start justify-between rounded-[3px] border p-3 text-left transition-colors ${
                vacio === true
                  ? 'border-lpg bg-lpg-soft text-lpg-dark ring-2 ring-lpg/15'
                  : 'border-linea bg-papel text-acero hover:border-acero/40'
              }`}
            >
              <PackageCheck className={`h-5 w-5 ${vacio === true ? 'text-lpg' : ''}`} />
              <span className="text-sm font-semibold leading-tight">Sí, recogí el vacío</span>
            </button>
            <button
              type="button"
              onClick={() => setVacio(false)}
              aria-pressed={vacio === false}
              className={`flex min-h-[76px] flex-col items-start justify-between rounded-[3px] border p-3 text-left transition-colors ${
                vacio === false
                  ? 'border-brass bg-brass-soft text-brass ring-2 ring-brass/15'
                  : 'border-linea bg-papel text-acero hover:border-acero/40'
              }`}
            >
              <PackageX className={`h-5 w-5 ${vacio === false ? 'text-brass' : ''}`} />
              <span className="text-sm font-semibold leading-tight">No, no dejó vacío</span>
            </button>
          </div>
        </section>

        <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
          <div className="flex items-center justify-between border-b border-linea px-4 py-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-tinta">
              <Wallet className="h-4 w-4 text-acero" />
              Pago recibido
            </div>
            <span className="text-xs text-acero">Puede ser mixto</span>
          </div>

          <div className="divide-y divide-linea">
            <MoneyField
              id="pago-efectivo"
              label="Efectivo"
              icon={Banknote}
              value={efectivo}
              onChange={setEfectivo}
              onExact={fillCash}
            />
            <MoneyField
              id="pago-yape"
              label="Yape"
              icon={Smartphone}
              value={yape}
              onChange={setYape}
            />
            <div className="px-4 pb-4">
              <label htmlFor="pago-yape-op" className="field-label">
                N.º de operación Yape (opcional)
              </label>
              <input
                id="pago-yape-op"
                type="text"
                value={numeroOperacion}
                onChange={(event) => setNumeroOperacion(event.target.value)}
                placeholder="Ej. 987654321"
                className="field-control"
              />
            </div>

            <div className="px-4 py-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="flex items-center gap-2 text-sm font-semibold text-tinta">
                    <Ticket className="h-4 w-4 text-acero" />
                    Vales FISE
                  </p>
                  <p className="mt-1 text-xs text-acero">S/ 20.00 por vale</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setVales((value) => Math.max(0, value - 1))}
                    disabled={vales === 0}
                    className="grid h-12 w-12 place-items-center rounded-[3px] border border-linea bg-hueso text-tinta transition-colors hover:border-acero/50 disabled:opacity-35"
                    aria-label="Quitar un vale FISE"
                  >
                    <Minus className="h-5 w-5" />
                  </button>
                  <span className="w-10 text-center font-display text-2xl font-bold tabular-nums text-tinta" aria-live="polite">
                    {vales}
                  </span>
                  <button
                    type="button"
                    onClick={() => setVales((value) => value + 1)}
                    className="grid h-12 w-12 place-items-center rounded-[3px] border border-linea bg-hueso text-tinta transition-colors hover:border-acero/50"
                    aria-label="Agregar un vale FISE"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-acero">Cubre</span>
                <span className="font-semibold tabular-nums text-tinta">{money(valesAmount)}</span>
              </div>
              {fisePending ? (
                <p className="mt-2 rounded-[2px] bg-brass-soft px-2.5 py-2 text-[11px] leading-relaxed text-brass">
                  {vales === 1 ? 'Este vale queda' : 'Estos vales quedan'} pendiente(s) de conciliar con el SMS del dueño.
                </p>
              ) : null}
            </div>
          </div>
        </section>

        <section className="rounded-[3px] border border-linea bg-papel">
          <div className="flex items-center justify-between border-b border-linea px-4 py-3">
            <span className="text-sm font-semibold text-tinta">Resumen del cobro</span>
            <Badge tone={state.key === 'paid' ? 'green' : state.key === 'partial' ? 'amber' : 'red'}>
              {state.label}
            </Badge>
          </div>
          <div className="space-y-2.5 px-4 py-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-acero">Recibido</span>
              <span className="font-semibold tabular-nums text-tinta">{money(paid)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-acero">{state.balance > 0 ? 'Saldo pendiente' : 'Vuelto'}</span>
              <span
                className={`font-display text-xl font-bold tabular-nums ${
                  state.balance > 0 ? 'text-flame' : 'text-pino'
                }`}
              >
                {money(state.balance > 0 ? state.balance : vuelto)}
              </span>
            </div>
            {vales > 0 ? (
              <div className="flex items-center justify-between gap-3 border-t border-linea pt-2.5">
                <span className="text-acero">Vales FISE</span>
                <span className="font-semibold text-brass">
                  {vales} × S/ 20.00
                </span>
              </div>
            ) : null}
          </div>
        </section>

        {vacio === false ? (
          <div className="flex gap-3 rounded-[3px] border border-brass/30 bg-brass-soft p-3.5 text-brass">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="text-xs leading-relaxed">
              Sin vacío, el cliente queda con un balón prestado. Es una operación aparte de la venta y no debe quedar solo
              como fiado.
            </p>
          </div>
        ) : null}
      </div>

      <div className="sticky bottom-0 border-t border-linea bg-hueso/95 px-4 py-4 backdrop-blur sm:px-5">
        <button
          type="button"
          onClick={() => submit(false)}
          disabled={vacio === null || saving}
          aria-busy={saving}
          className="btn-primary h-14 w-full text-base"
        >
          {saving ? 'Guardando…' : 'Guardar venta'}
        </button>
        {vacio === false ? (
          <button
            type="button"
            onClick={() => submit(true)}
            disabled={saving}
            aria-busy={saving}
            className="btn-quiet mt-1.5 w-full"
          >
            Guardar venta y registrar préstamo
          </button>
        ) : (
          <p className="mt-2 text-center text-[11px] text-acero">
            {saving
              ? 'Guardando la venta, no cierres la pantalla.'
              : vacio === null
                ? 'Indica si recogiste el vacío.'
                : 'El saldo se calcula automáticamente.'}
          </p>
        )}
      </div>
    </Modal>
  )
}
