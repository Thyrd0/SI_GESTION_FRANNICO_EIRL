import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  Banknote,
  CalendarDays,
  ChevronRight,
  CircleDollarSign,
  HandCoins,
  PackageCheck,
  Phone,
  ReceiptText,
  Search,
  Smartphone,
  Ticket,
  UserRound,
  X,
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { apiMessage, rows } from '../api/client'
import { fetchEstadoCuenta, fetchResumenCobranza, listVentas } from '../api/ventas'
import { FISE_VALOR } from '../lib/constantes'
import { longDate, shortDate, startOfToday, timeLabel } from '../lib/dates'
import { money, moneyInput, parseMoney } from '../lib/format'
import { nuevoClientUuid } from '../lib/ids'
import { ROLES } from '../lib/roles'

const ESTADOS = [
  { value: '', label: 'Todos los estados' },
  { value: 'FIADA', label: 'Fiados' },
  { value: 'PARCIAL', label: 'Pago parcial' },
  { value: 'PAGADA', label: 'Pagadas' },
  { value: 'ANULADA', label: 'Anuladas' },
]

const ESTADO_LABEL = {
  PAGADA: 'Pagada',
  PARCIAL: 'Pago parcial',
  FIADA: 'Fiado',
  ANULADA: 'Anulada',
}

const ESTADO_TONE = {
  PAGADA: 'green',
  PARCIAL: 'amber',
  FIADA: 'red',
  ANULADA: 'neutral',
}

const METODO_LABEL = {
  EFECTIVO: 'Efectivo',
  YAPE: 'Yape',
  FISE: 'Vale FISE',
}

const datePart = (value) => (value ? String(value).slice(0, 10) : '')
const num = (value) => Number(value || 0)

function normalizePago(pago) {
  return {
    id: pago.id,
    ventaId: pago.venta_id ?? pago.venta,
    monto: num(pago.monto),
    metodo: pago.metodo,
    metodoLabel: pago.metodo_display || METODO_LABEL[pago.metodo] || pago.metodo,
    fecha: pago.fecha_hora,
    fechaDia: datePart(pago.fecha_hora),
    hora: timeLabel(pago.fecha_hora),
    numeroOperacion: pago.numero_operacion || '',
    estadoConciliacion: pago.estado_conciliacion,
    conciliacionLabel: pago.conciliacion_display || '',
    registradoPor: pago.registrado_por_nombre || 'Sistema',
    fechaConciliacion: pago.fecha_conciliacion,
    conciliadoPor: pago.conciliado_por_nombre || '',
    observacion: pago.observacion || '',
  }
}

function normalizeVenta(item) {
  return {
    id: item.id,
    clienteId: item.cliente,
    cliente: item.cliente_info?.nombre || 'Cliente ocasional',
    documento: item.cliente_info?.documento || '',
    telefono: item.cliente_info?.telefono || '',
    direccion: item.cliente_info?.direccion_referencia || '',
    repartidorId: item.repartidor,
    repartidor: item.repartidor_nombre || 'No asignado',
    fecha: item.fecha_hora,
    fechaDia: datePart(item.fecha_hora),
    hora: timeLabel(item.fecha_hora),
    total: num(item.total),
    pagado: num(item.total_pagado),
    saldo: num(item.saldo_pendiente),
    estado: item.estado,
    estadoLabel: ESTADO_LABEL[item.estado] || item.estado_display || item.estado,
    compromiso: datePart(item.fecha_compromiso_pago),
    fechaLimite: datePart(item.fecha_limite_pago),
    diasAtraso: num(item.dias_atraso),
    estaVencida: Boolean(item.esta_vencida),
    esSaldoInicial: Boolean(item.es_saldo_inicial),
    detalles: item.detalles || [],
    pagos: (item.pagos || []).map(normalizePago),
    observaciones: item.observaciones || '',
  }
}

function normalizePrestamo(item) {
  return {
    id: item.id,
    producto: item.producto_nombre || 'Balón',
    marca: item.producto_marca || '',
    cantidad: num(item.cantidad),
    repartidor: item.repartidor_nombre || 'No asignado',
    fechaPrestamo: datePart(item.fecha_prestamo),
    compromiso: datePart(item.fecha_compromiso_devolucion),
    diasAtraso: num(item.dias_atraso),
    estaVencido: Boolean(item.esta_vencido),
  }
}

function normalizeCuenta(data) {
  return {
    cliente: {
      id: data.cliente?.id,
      nombre: data.cliente?.nombre || 'Cliente',
      documento: data.cliente?.documento || '',
      telefono: data.cliente?.telefono || '',
      direccion: data.cliente?.direccion_referencia || '',
      tipo: data.cliente?.tipo || '',
    },
    resumen: {
      totalVentas: num(data.resumen?.total_ventas),
      totalPagado: num(data.resumen?.total_pagado),
      saldoTotal: num(data.resumen?.saldo_total),
      ventasConSaldo: num(data.resumen?.ventas_con_saldo),
      fiadosVencidos: num(data.resumen?.fiados_vencidos),
      montoVencido: num(data.resumen?.monto_vencido),
      diasAtrasoMax: num(data.resumen?.dias_atraso_max),
      prestamosActivos: num(data.resumen?.prestamos_activos),
      balonesPrestados: num(data.resumen?.balones_prestados),
      diasAtrasoPrestamosMax: num(data.resumen?.dias_atraso_prestamos_max),
    },
    ventas: (data.ventas || []).map(normalizeVenta),
    pagos: (data.pagos || []).map(normalizePago),
    prestamos: (data.prestamos || []).map(normalizePrestamo),
  }
}

function EstadoVenta({ venta }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Badge tone={ESTADO_TONE[venta.estado] || 'neutral'} dot>
        {venta.estadoLabel}
      </Badge>
      {venta.estaVencida ? (
        <Badge tone="red">
          {venta.diasAtraso} {venta.diasAtraso === 1 ? 'día' : 'días'} de atraso
        </Badge>
      ) : null}
    </div>
  )
}

function PagoModal({ venta, onClose, onSave, submitting = false }) {
  const [metodo, setMetodo] = useState('EFECTIVO')
  const [monto, setMonto] = useState(venta.saldo.toFixed(2))
  const [vales, setVales] = useState(1)
  const [numeroOperacion, setNumeroOperacion] = useState('')
  const [observacion, setObservacion] = useState('')
  const [error, setError] = useState('')
  const [clientUuid] = useState(nuevoClientUuid) // se genera al abrir el modal y se reutiliza en cada reintento
  const [saving, setSaving] = useState(false)
  const enviandoRef = useRef(false)

  const saldo = Number(venta.saldo.toFixed(2))
  const maxVales = Math.max(0, Math.floor(saldo / FISE_VALOR))
  const montoPago =
    metodo === 'FISE' ? Number((vales * FISE_VALOR).toFixed(2)) : Number(parseMoney(monto).toFixed(2))
  const restante = Math.max(Number((saldo - montoPago).toFixed(2)), 0)
  const excede = montoPago > saldo
  const valido = montoPago > 0 && !excede && (metodo !== 'FISE' || vales >= 1)

  function elegirMetodo(next) {
    setError('')
    setMetodo(next)
    if (next === 'FISE') setVales(1)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!valido || saving || enviandoRef.current) return
    enviandoRef.current = true
    setSaving(true)
    setError('')
    const payload = {
      client_uuid: clientUuid,
      metodo,
      ...(metodo === 'FISE' ? { vales } : { monto: montoPago }),
      ...(metodo === 'YAPE' && numeroOperacion.trim()
        ? { numero_operacion: numeroOperacion.trim() }
        : {}),
      ...(observacion.trim() ? { observacion: observacion.trim() } : {}),
    }
    try {
      const data = await onSave(payload)
      if (data) {
        onClose()
      } else {
        setError('No se pudo registrar el pago. Revisa el saldo y el mensaje del sistema.')
      }
    } finally {
      setSaving(false)
      enviandoRef.current = false
    }
  }

  const busy = submitting || saving

  return (
    <Modal
      open
      onClose={onClose}
      title={`Cobrar venta #${venta.id}`}
      description={`${venta.cliente} · saldo pendiente ${money(saldo)}`}
      size="sm"
    >
      <form onSubmit={handleSubmit}>
        <div className="space-y-4 p-4 sm:p-5">
          <div className="rounded-[3px] border border-linea bg-hueso px-4 py-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-acero">Saldo actual</span>
              <span className="font-display text-xl font-bold tabular-nums text-tinta">{money(saldo)}</span>
            </div>
            {venta.estaVencida ? (
              <p className="mt-1.5 flex items-center gap-1.5 text-xs text-flame">
                <AlertTriangle className="h-3.5 w-3.5" />
                Vencido hace {venta.diasAtraso} {venta.diasAtraso === 1 ? 'día' : 'días'}.
              </p>
            ) : null}
          </div>

          <fieldset>
            <legend className="field-label">Método de pago</legend>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Método de pago">
              {[
                { id: 'EFECTIVO', label: 'Efectivo', icon: Banknote },
                { id: 'YAPE', label: 'Yape', icon: Smartphone },
                { id: 'FISE', label: 'FISE', icon: Ticket },
              ].map((option) => {
                const Icon = option.icon
                const active = metodo === option.id
                const disabled = option.id === 'FISE' && maxVales < 1
                return (
                  <button
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={disabled}
                    onClick={() => elegirMetodo(option.id)}
                    className={`flex min-h-12 flex-col items-center justify-center gap-1 rounded-[3px] border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                      active
                        ? 'border-lpg bg-lpg-soft text-lpg-dark'
                        : 'border-linea bg-papel text-acero hover:border-acero/40'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {option.label}
                  </button>
                )
              })}
            </div>
            {maxVales < 1 ? (
              <p className="mt-2 text-[11px] leading-relaxed text-acero">
                El saldo es menor a S/ {FISE_VALOR.toFixed(2)}; no se puede aplicar un vale FISE.
              </p>
            ) : null}
          </fieldset>

          {metodo === 'FISE' ? (
            <div>
              <label htmlFor="vales-fise" className="field-label">
                Cantidad de vales FISE
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVales((current) => Math.max(1, current - 1))}
                  className="btn-secondary h-12 w-12 shrink-0 px-0 text-lg"
                  aria-label="Quitar un vale"
                >
                  −
                </button>
                <input
                  id="vales-fise"
                  type="number"
                  min="1"
                  max={maxVales}
                  value={vales}
                  onChange={(event) =>
                    setVales(Math.max(1, Math.min(maxVales, Number(event.target.value) || 1)))
                  }
                  className="field-control text-center tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setVales((current) => Math.min(maxVales, current + 1))}
                  className="btn-secondary h-12 w-12 shrink-0 px-0 text-lg"
                  aria-label="Agregar un vale"
                >
                  +
                </button>
              </div>
              <p className="field-hint">
                Cada vale cubre {money(FISE_VALOR)}. Queda pendiente hasta que el dueño confirme el SMS
                de afiliación.
              </p>
            </div>
          ) : (
            <div>
              <label htmlFor="monto-pago" className="field-label">
                Monto del pago
              </label>
              <input
                id="monto-pago"
                type="text"
                inputMode="decimal"
                value={monto}
                onChange={(event) => {
                  setError('')
                  setMonto(moneyInput(event.target.value))
                }}
                className="field-control text-lg tabular-nums"
                autoFocus
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setMonto(saldo.toFixed(2))}
                  className="btn-quiet min-h-9 px-2.5 text-xs"
                >
                  Todo el saldo
                </button>
                {[20, 50].map((montoRapido) =>
                  montoRapido < saldo ? (
                    <button
                      key={montoRapido}
                      type="button"
                      onClick={() => setMonto(String(montoRapido))}
                      className="btn-quiet min-h-9 px-2.5 text-xs"
                    >
                      {money(montoRapido)}
                    </button>
                  ) : null,
                )}
              </div>
            </div>
          )}

          {metodo === 'YAPE' ? (
            <label className="block">
              <span className="field-label">N.º de operación (opcional)</span>
              <input
                type="text"
                value={numeroOperacion}
                onChange={(event) => setNumeroOperacion(event.target.value)}
                placeholder="Ej. 123456"
                className="field-control"
              />
            </label>
          ) : null}

          <label className="block">
            <span className="field-label">Observación (opcional)</span>
            <input
              type="text"
              value={observacion}
              onChange={(event) => setObservacion(event.target.value)}
              placeholder="Ej. pago parcial acordado con el dueño"
              className="field-control"
            />
          </label>

          <div className="rounded-[3px] border border-linea bg-papel px-4 py-3">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="text-acero">Pago a registrar</span>
              <span className="font-semibold tabular-nums text-tinta">{money(montoPago)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 border-t border-linea pt-2 text-sm">
              <span className="text-acero">Saldo después del pago</span>
              <span
                className={`font-semibold tabular-nums ${
                  restante === 0 ? 'text-pino' : 'text-flame'
                }`}
              >
                {money(restante)}
              </span>
            </div>
          </div>

          {excede ? (
            <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-3 py-2 text-xs text-flame" role="alert">
              El pago no puede superar el saldo pendiente ({money(saldo)}).
            </p>
          ) : null}
          {error ? (
            <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-3 py-2 text-xs text-flame" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="sticky bottom-0 border-t border-linea bg-hueso/95 px-4 py-4 backdrop-blur sm:px-5">
          <button type="submit" disabled={!valido || busy} className="btn-primary h-14 w-full">
            <HandCoins className="h-4 w-4" />
            {busy ? 'Registrando pago…' : `Registrar pago de ${money(montoPago)}`}
          </button>
          <p className="mt-2 text-center text-[11px] text-acero">
            El saldo y el estado de la venta se recalculan en el backend.
          </p>
        </div>
      </form>
    </Modal>
  )
}

function CuentaCliente({ cuenta, loading, canPay, onPagar, onClose }) {
  if (loading && !cuenta) {
    return (
      <div className="rounded-[3px] border border-linea bg-papel px-5 py-12 text-center text-sm text-acero">
        Cargando estado de cuenta…
      </div>
    )
  }

  if (!cuenta) {
    return (
      <div className="rounded-[3px] border border-dashed border-linea bg-papel px-5 py-12 text-center">
        <UserRound className="mx-auto h-8 w-8 text-acero" />
        <p className="mt-3 font-display text-lg font-bold text-tinta">Selecciona una venta</p>
        <p className="mt-1 text-sm leading-relaxed text-acero">
          Al elegir una venta verás el estado de cuenta completo del cliente: ventas, pagos, saldo,
          préstamos activos y días de atraso.
        </p>
      </div>
    )
  }

  const { cliente, resumen, ventas, pagos, prestamos } = cuenta
  const diasAtraso = Math.max(resumen.diasAtrasoMax, resumen.diasAtrasoPrestamosMax)

  return (
    <div className="space-y-4">
      <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
        <div className="flex items-start justify-between gap-3 border-b border-linea px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <p className="eyebrow">Estado de cuenta</p>
            <h2 className="mt-1 truncate font-display text-xl font-bold tracking-[-0.02em] text-tinta">
              {cliente.nombre}
            </h2>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-acero">
              {cliente.documento ? <span>DNI/RUC {cliente.documento}</span> : null}
              {cliente.telefono ? (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3" /> {cliente.telefono}
                </span>
              ) : null}
            </div>
            {cliente.direccion ? (
              <p className="mt-1 text-xs leading-snug text-acero">{cliente.direccion}</p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-[3px] text-acero hover:bg-neblina hover:text-tinta"
            aria-label="Cerrar estado de cuenta"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 divide-x divide-y divide-linea border-b border-linea sm:grid-cols-4 sm:divide-y-0">
          <div className="px-3 py-3 sm:px-4">
            <p className="text-[10px] leading-snug text-acero">Saldo total</p>
            <p
              className={`mt-1 font-display text-lg font-bold tabular-nums ${
                resumen.saldoTotal > 0 ? 'text-flame' : 'text-pino'
              }`}
            >
              {money(resumen.saldoTotal)}
            </p>
          </div>
          <div className="px-3 py-3 sm:px-4">
            <p className="text-[10px] leading-snug text-acero">Préstamos activos</p>
            <p className="mt-1 font-display text-lg font-bold tabular-nums text-tinta">
              {resumen.prestamosActivos}
              <span className="ml-1 text-xs font-medium text-acero">
                ({resumen.balonesPrestados} balones)
              </span>
            </p>
          </div>
          <div className="px-3 py-3 sm:px-4">
            <p className="text-[10px] leading-snug text-acero">Días de atraso</p>
            <p
              className={`mt-1 font-display text-lg font-bold tabular-nums ${
                diasAtraso > 0 ? 'text-flame' : 'text-tinta'
              }`}
            >
              {diasAtraso}
            </p>
          </div>
          <div className="px-3 py-3 sm:px-4">
            <p className="text-[10px] leading-snug text-acero">Fiados vencidos</p>
            <p className="mt-1 font-display text-lg font-bold tabular-nums text-brass">
              {resumen.fiadosVencidos}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-4 gap-y-1 px-4 py-2.5 text-[11px] text-acero sm:px-5">
          <span>Ventas: {money(resumen.totalVentas)}</span>
          <span>Pagado: {money(resumen.totalPagado)}</span>
          {resumen.montoVencido > 0 ? (
            <span className="font-semibold text-flame">Vencido: {money(resumen.montoVencido)}</span>
          ) : null}
        </div>
      </section>

      <section className="rounded-[3px] border border-linea bg-papel">
        <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-tinta">
            <ReceiptText className="h-4 w-4 text-acero" /> Ventas
          </h3>
          <span className="text-xs text-acero">{ventas.length}</span>
        </div>
        {ventas.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-acero">Sin ventas registradas.</p>
        ) : (
          <ul className="divide-y divide-linea">
            {ventas.map((venta) => (
              <li key={venta.id} className="px-4 py-3 sm:px-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-tinta">
                      Venta #{venta.id}{' '}
                      <span className="font-normal text-acero">
                        · {shortDate(venta.fechaDia)}
                        {venta.hora ? ` ${venta.hora}` : ''}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-acero">
                      {venta.repartidor}
                      {venta.esSaldoInicial ? ' · deuda de carga inicial' : ''}
                    </p>
                    <div className="mt-2">
                      <EstadoVenta venta={venta} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-sm font-semibold tabular-nums text-tinta">{money(venta.total)}</p>
                    <p className="mt-0.5 text-[11px] text-acero">
                      Pagado {money(venta.pagado)}
                    </p>
                    <p
                      className={`mt-0.5 text-sm font-semibold tabular-nums ${
                        venta.saldo > 0 ? 'text-flame' : 'text-pino'
                      }`}
                    >
                      Saldo {money(venta.saldo)}
                    </p>
                  </div>
                </div>
                {canPay && venta.saldo > 0 ? (
                  <button
                    type="button"
                    onClick={() => onPagar(venta)}
                    className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-[3px] border border-lpg/25 bg-lpg-soft px-3 text-xs font-semibold text-lpg-dark transition-colors hover:border-lpg/50 hover:bg-lpg/10"
                  >
                    <HandCoins className="h-3.5 w-3.5" /> Cobrar esta venta
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-[3px] border border-linea bg-papel">
        <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-tinta">
            <CircleDollarSign className="h-4 w-4 text-acero" /> Pagos
          </h3>
          <span className="text-xs text-acero">{pagos.length}</span>
        </div>
        {pagos.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-acero">Sin pagos registrados.</p>
        ) : (
          <ul className="divide-y divide-linea">
            {pagos.map((pago) => (
              <li key={pago.id} className="px-4 py-3 sm:px-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-tinta">
                      {pago.metodoLabel}{' '}
                      <span className="font-normal text-acero">
                        · Venta #{pago.ventaId} · {shortDate(pago.fechaDia)}
                        {pago.hora ? ` ${pago.hora}` : ''}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-acero">Registrado por {pago.registradoPor}</p>
                    {pago.numeroOperacion ? (
                      <p className="mt-0.5 text-xs text-acero">Operación {pago.numeroOperacion}</p>
                    ) : null}
                    {pago.observacion ? (
                      <p className="mt-1 text-xs leading-snug text-acero">{pago.observacion}</p>
                    ) : null}
                    {pago.metodo === 'FISE' ? (
                      <div className="mt-1.5">
                        <Badge tone={pago.estadoConciliacion === 'CONCILIADO' ? 'green' : 'amber'} dot>
                          {pago.estadoConciliacion === 'CONCILIADO'
                            ? 'FISE conciliado'
                            : 'FISE pendiente'}
                        </Badge>
                        {pago.estadoConciliacion === 'CONCILIADO' ? (
                          <p className="mt-1 text-[11px] text-acero">
                            {pago.conciliadoPor ? `Por ${pago.conciliadoPor}` : 'Conciliado'}
                            {pago.fechaConciliacion ? ` · ${shortDate(datePart(pago.fechaConciliacion))}` : ''}
                          </p>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums text-pino">
                    {money(pago.monto)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-[3px] border border-linea bg-papel">
        <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-tinta">
            <PackageCheck className="h-4 w-4 text-acero" /> Préstamos activos
          </h3>
          <span className="text-xs text-acero">{prestamos.length}</span>
        </div>
        {prestamos.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-acero">Sin préstamos activos.</p>
        ) : (
          <ul className="divide-y divide-linea">
            {prestamos.map((prestamo) => (
              <li key={prestamo.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-5">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-tinta">
                    {prestamo.cantidad} × {prestamo.producto}
                  </p>
                  <p className="mt-0.5 text-xs text-acero">
                    {prestamo.repartidor} · compromiso {shortDate(prestamo.compromiso)}
                  </p>
                </div>
                {prestamo.estaVencido ? (
                  <Badge tone="red">{prestamo.diasAtraso} días</Badge>
                ) : (
                  <Badge tone="neutral">En plazo</Badge>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

export function VentasCobros({ repartidores = [], submitting = false, role, onRegistrarPago }) {
  const canPay = [ROLES.ADMIN, ROLES.REPARTIDOR].includes(role)
  const [ventas, setVentas] = useState([])
  const [resumen, setResumen] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [fecha, setFecha] = useState('')
  const [repartidor, setRepartidor] = useState('')
  const [estado, setEstado] = useState('')
  const [soloVencidas, setSoloVencidas] = useState(false)
  const [selectedId, setSelectedId] = useState(null)
  const [cuenta, setCuenta] = useState(null)
  const [cuentaLoading, setCuentaLoading] = useState(false)
  const [payingSale, setPayingSale] = useState(null)
  const detailRef = useRef(null)
  const ventasRequest = useRef(0)
  const cuentaRequest = useRef(0)

  const loadVentas = useCallback(async () => {
    const requestId = ++ventasRequest.current
    setLoading(true)
    setError('')
    try {
      const params = { ordering: 'deuda', page_size: 200 }
      if (query.trim()) params.q = query.trim()
      if (fecha) params.fecha = fecha
      if (repartidor) params.repartidor = repartidor
      if (estado) params.estado = estado
      if (soloVencidas) params.vencidas = 'true'
      const { data } = await listVentas(params)
      if (requestId !== ventasRequest.current) return
      const list = rows(data).map(normalizeVenta)
      setVentas(list)
      setSelectedId((current) =>
        current && list.some((venta) => venta.id === current) ? current : null,
      )
    } catch (requestError) {
      if (requestId !== ventasRequest.current) return
      setError(apiMessage(requestError, 'No se pudo cargar las ventas.'))
    } finally {
      if (requestId === ventasRequest.current) setLoading(false)
    }
  }, [query, fecha, repartidor, estado, soloVencidas])

  const loadResumen = useCallback(async () => {
    try {
      const { data } = await fetchResumenCobranza()
      setResumen({
        porCobrar: num(data.por_cobrar),
        ventasConSaldo: num(data.ventas_con_saldo),
        fiadosVencidos: num(data.fiados_vencidos),
        montoVencido: num(data.monto_vencido),
        diasAtrasoMax: num(data.dias_atraso_max),
      })
    } catch {
      // La alerta es informativa; si falla, el listado sigue funcionando.
    }
  }, [])

  const loadCuenta = useCallback(async (clienteId) => {
    const requestId = ++cuentaRequest.current
    setCuentaLoading(true)
    try {
      const { data } = await fetchEstadoCuenta(clienteId)
      if (requestId !== cuentaRequest.current) return
      setCuenta(normalizeCuenta(data))
    } catch (requestError) {
      if (requestId !== cuentaRequest.current) return
      setError(apiMessage(requestError, 'No se pudo cargar el estado de cuenta.'))
      setCuenta(null)
    } finally {
      if (requestId === cuentaRequest.current) setCuentaLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(loadVentas, 250)
    return () => window.clearTimeout(timer)
  }, [loadVentas])

  useEffect(() => {
    loadResumen()
  }, [loadResumen])

  const selectedVenta = useMemo(
    () => ventas.find((venta) => venta.id === selectedId) || null,
    [ventas, selectedId],
  )

  useEffect(() => {
    if (selectedVenta?.clienteId) {
      loadCuenta(selectedVenta.clienteId)
    } else {
      cuentaRequest.current += 1
      setCuenta(null)
      setCuentaLoading(false)
    }
  }, [selectedVenta?.clienteId, loadCuenta])

  function handleSelect(venta) {
    setSelectedId(venta.id)
    window.requestAnimationFrame(() => {
      detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  async function handleSavePago(payload) {
    if (!payingSale) return null
    const sale = payingSale
    const data = await onRegistrarPago?.(sale.id, payload)
    if (data) {
      await Promise.all([
        loadVentas(),
        loadResumen(),
        sale.clienteId ? loadCuenta(sale.clienteId) : Promise.resolve(),
      ])
    }
    return data
  }

  function verVencidos() {
    setSoloVencidas(true)
    setEstado('')
    setFecha('')
    window.requestAnimationFrame(() => {
      document.getElementById('lista-ventas')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  function limpiarFiltros() {
    setQuery('')
    setFecha('')
    setRepartidor('')
    setEstado('')
    setSoloVencidas(false)
  }

  const totalPorCobrar =
    resumen?.porCobrar ?? ventas.reduce((total, venta) => total + (venta.saldo > 0 ? venta.saldo : 0), 0)
  const ventasConSaldo =
    resumen?.ventasConSaldo ?? ventas.filter((venta) => venta.saldo > 0).length
  const fiadosVencidos = resumen?.fiadosVencidos ?? 0
  const montoVencido = resumen?.montoVencido ?? 0
  const hayFiltros = Boolean(query || fecha || repartidor || estado || soloVencidas)

  return (
    <div className="pb-12">
      <header className="flex flex-col gap-6 border-b border-linea pb-6 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-sm font-medium text-acero">{longDate(startOfToday())}</p>
          <h1 className="mt-1 font-display text-[38px] font-bold leading-[0.95] tracking-[-0.045em] text-tinta sm:text-5xl">
            Ventas y cobros
          </h1>
          <p className="mt-3 max-w-[62ch] text-sm leading-relaxed text-acero">
            Cobra los fiados y pagos parciales de la entrega. El estado de cuenta reúne ventas, pagos,
            saldo, préstamos activos y días de atraso del cliente.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4 xl:w-auto xl:min-w-[520px]">
          <div className="rounded-[3px] border border-linea bg-papel px-3 py-3">
            <p className="text-[10px] leading-snug text-acero">Por cobrar</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-tinta">
              {money(totalPorCobrar)}
            </p>
          </div>
          <div className="rounded-[3px] border border-flame/30 bg-flame/5 px-3 py-3">
            <p className="text-[10px] leading-snug text-flame-dark">Fiados vencidos</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-flame">
              {fiadosVencidos}
            </p>
          </div>
          <div className="rounded-[3px] border border-linea bg-papel px-3 py-3">
            <p className="text-[10px] leading-snug text-acero">Ventas con saldo</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-tinta">
              {ventasConSaldo}
            </p>
          </div>
          <div className="rounded-[3px] border border-linea bg-papel px-3 py-3">
            <p className="text-[10px] leading-snug text-acero">Atraso máximo</p>
            <p className="mt-1 font-display text-xl font-bold tabular-nums text-brass">
              {resumen?.diasAtrasoMax ?? 0}
              <span className="ml-1 text-xs font-medium text-acero">días</span>
            </p>
          </div>
        </div>
      </header>

      {error ? (
        <p className="mt-4 rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">
          {error}
        </p>
      ) : null}

      {fiadosVencidos > 0 ? (
        <div className="mt-5 flex flex-col gap-3 rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-flame" />
            <div>
              <p className="text-sm font-semibold text-flame-dark">
                {fiadosVencidos} {fiadosVencidos === 1 ? 'fiado vencido' : 'fiados vencidos'} por{' '}
                {money(montoVencido)}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-flame-dark/90">
                Sin fecha de compromiso, la alerta salta a los 7 días de la venta (RF-VEN-11).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={soloVencidas ? limpiarFiltros : verVencidos}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-[3px] border border-flame/30 bg-papel px-3 text-xs font-semibold text-flame transition-colors hover:bg-flame/10"
          >
            {soloVencidas ? 'Quitar filtro' : 'Ver vencidos'}
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px] xl:items-start xl:gap-8">
        <div className="min-w-0">
          <section id="lista-ventas" aria-labelledby="titulo-ventas" className="scroll-mt-24">
            <div className="flex flex-col gap-3 border-b border-linea pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="titulo-ventas" className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">
                  Ventas
                </h2>
                <p className="text-xs text-acero">
                  {loading ? 'Cargando…' : `${ventas.length} ventas en el filtro actual`}
                </p>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                <div className="relative min-w-0 flex-1 sm:min-w-[240px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
                  <input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Buscar cliente, DNI o teléfono"
                    aria-label="Buscar ventas por cliente"
                    className="h-11 w-full rounded-[3px] border border-linea bg-papel pl-9 pr-3 text-sm text-tinta placeholder:text-acero focus:border-lpg focus:ring-2 focus:ring-lpg/20"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium text-acero">
                  <CalendarDays className="h-4 w-4" />
                  <span className="sr-only">Filtrar por fecha</span>
                  <input
                    type="date"
                    value={fecha}
                    onChange={(event) => setFecha(event.target.value)}
                    className="h-11 rounded-[3px] border border-linea bg-papel px-2 text-sm text-tinta focus:border-lpg"
                  />
                </label>
                <select
                  value={repartidor}
                  onChange={(event) => setRepartidor(event.target.value)}
                  aria-label="Filtrar por repartidor"
                  className="h-11 rounded-[3px] border border-linea bg-papel px-2 text-sm text-tinta focus:border-lpg"
                >
                  <option value="">Todos los repartidores</option>
                  {repartidores.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.nombre_completo || item.username}
                    </option>
                  ))}
                </select>
                <select
                  value={estado}
                  onChange={(event) => setEstado(event.target.value)}
                  aria-label="Filtrar por estado de venta"
                  className="h-11 rounded-[3px] border border-linea bg-papel px-2 text-sm text-tinta focus:border-lpg"
                >
                  {ESTADOS.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
                <label className="flex min-h-11 items-center gap-2 rounded-[3px] border border-linea bg-papel px-3 text-xs font-semibold text-acero">
                  <input
                    type="checkbox"
                    checked={soloVencidas}
                    onChange={(event) => setSoloVencidas(event.target.checked)}
                    className="h-4 w-4 accent-flame"
                  />
                  Solo vencidos
                </label>
                {hayFiltros ? (
                  <button type="button" onClick={limpiarFiltros} className="btn-quiet min-h-11 text-xs">
                    <X className="h-3.5 w-3.5" /> Limpiar
                  </button>
                ) : null}
              </div>
            </div>

            {loading && ventas.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-acero">Cargando ventas…</p>
            ) : ventas.length === 0 ? (
              <div className="mt-4 rounded-[3px] border border-dashed border-linea bg-papel px-6 py-14 text-center">
                <ReceiptText className="mx-auto h-8 w-8 text-acero" />
                <p className="mt-3 font-display text-lg font-bold text-tinta">No hay ventas para este filtro</p>
                <p className="mt-1 text-sm leading-relaxed text-acero">
                  Prueba con otro cliente, fecha, repartidor o estado. Si el repartidor no tiene ventas
                  propias, el estado de cuenta del cliente sigue disponible al abrir una venta.
                </p>
              </div>
            ) : (
              <>
                <div className="mt-4 hidden overflow-x-auto rounded-[3px] border border-linea bg-papel lg:block">
                  <table className="w-full min-w-[980px] text-left">
                    <caption className="sr-only">Ventas y saldos pendientes de cobro</caption>
                    <thead className="border-b border-linea bg-neblina/60 text-xs font-semibold text-acero">
                      <tr>
                        <th scope="col" className="px-4 py-3">Fecha</th>
                        <th scope="col" className="px-4 py-3">Cliente</th>
                        <th scope="col" className="px-4 py-3">Repartidor</th>
                        <th scope="col" className="px-4 py-3 text-right">Total</th>
                        <th scope="col" className="px-4 py-3 text-right">Pagado</th>
                        <th scope="col" className="px-4 py-3 text-right">Saldo</th>
                        <th scope="col" className="px-4 py-3">Estado</th>
                        <th scope="col" className="px-4 py-3 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-linea">
                      {ventas.map((venta) => {
                        const selected = venta.id === selectedId
                        return (
                          <tr
                            key={venta.id}
                            className={`transition-colors ${
                              selected ? 'bg-lpg-soft/40' : 'hover:bg-hueso/70'
                            }`}
                          >
                            <td className="whitespace-nowrap px-4 py-3.5 text-sm text-acero">
                              {shortDate(venta.fechaDia)}
                              {venta.hora ? (
                                <span className="ml-1 text-[11px] text-acero/80">{venta.hora}</span>
                              ) : null}
                            </td>
                            <td className="px-4 py-3.5">
                              <button
                                type="button"
                                onClick={() => handleSelect(venta)}
                                className="text-left text-sm font-semibold text-tinta hover:text-lpg"
                              >
                                {venta.cliente}
                              </button>
                              <div className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-acero">
                                {venta.documento ? <span>{venta.documento}</span> : null}
                                {venta.esSaldoInicial ? (
                                  <span className="font-semibold text-brass">Saldo inicial</span>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-acero">{venta.repartidor}</td>
                            <td className="px-4 py-3.5 text-right text-sm tabular-nums text-tinta">
                              {money(venta.total)}
                            </td>
                            <td className="px-4 py-3.5 text-right text-sm tabular-nums text-acero">
                              {money(venta.pagado)}
                            </td>
                            <td
                              className={`px-4 py-3.5 text-right text-sm font-semibold tabular-nums ${
                                venta.saldo > 0 ? 'text-flame' : 'text-pino'
                              }`}
                            >
                              {money(venta.saldo)}
                            </td>
                            <td className="px-4 py-3.5">
                              <EstadoVenta venta={venta} />
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleSelect(venta)}
                                  className="inline-flex min-h-10 items-center gap-1 rounded-[3px] border border-linea px-2.5 text-xs font-semibold text-acero transition-colors hover:border-lpg/40 hover:text-lpg"
                                >
                                  Ver cuenta
                                </button>
                                {canPay && venta.saldo > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => setPayingSale(venta)}
                                    className="inline-flex min-h-10 items-center gap-1 rounded-[3px] border border-lpg/25 bg-lpg-soft px-2.5 text-xs font-semibold text-lpg-dark transition-colors hover:border-lpg/50 hover:bg-lpg/10"
                                  >
                                    <HandCoins className="h-3.5 w-3.5" /> Cobrar
                                  </button>
                                ) : null}
                              </div>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 space-y-3 lg:hidden">
                  {ventas.map((venta) => {
                    const selected = venta.id === selectedId
                    return (
                      <article
                        key={venta.id}
                        className={`overflow-hidden rounded-[3px] border bg-papel ${
                          selected ? 'border-lpg' : 'border-linea'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-2.5">
                          <span className="text-xs font-medium text-acero">
                            {shortDate(venta.fechaDia)}
                            {venta.hora ? ` · ${venta.hora}` : ''}
                          </span>
                          <EstadoVenta venta={venta} />
                        </div>
                        <div className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => handleSelect(venta)}
                            className="text-left"
                          >
                            <h3 className="text-base font-semibold leading-tight text-tinta">
                              {venta.cliente}
                            </h3>
                            <p className="mt-0.5 text-xs text-acero">
                              {venta.repartidor}
                              {venta.documento ? ` · ${venta.documento}` : ''}
                            </p>
                          </button>
                          <dl className="mt-3 grid grid-cols-3 divide-x divide-linea rounded-[3px] border border-linea bg-hueso">
                            <div className="px-2.5 py-2">
                              <dt className="text-[10px] text-acero">Total</dt>
                              <dd className="mt-0.5 text-sm font-semibold tabular-nums text-tinta">
                                {money(venta.total)}
                              </dd>
                            </div>
                            <div className="px-2.5 py-2">
                              <dt className="text-[10px] text-acero">Pagado</dt>
                              <dd className="mt-0.5 text-sm font-semibold tabular-nums text-tinta">
                                {money(venta.pagado)}
                              </dd>
                            </div>
                            <div className="px-2.5 py-2">
                              <dt className="text-[10px] text-acero">Saldo</dt>
                              <dd
                                className={`mt-0.5 text-sm font-semibold tabular-nums ${
                                  venta.saldo > 0 ? 'text-flame' : 'text-pino'
                                }`}
                              >
                                {money(venta.saldo)}
                              </dd>
                            </div>
                          </dl>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handleSelect(venta)}
                              className="btn-secondary h-11 text-xs"
                            >
                              Ver cuenta
                            </button>
                            {canPay && venta.saldo > 0 ? (
                              <button
                                type="button"
                                onClick={() => setPayingSale(venta)}
                                className="btn-primary h-11 text-xs"
                              >
                                <HandCoins className="h-4 w-4" /> Cobrar
                              </button>
                            ) : (
                              <span className="inline-flex h-11 items-center justify-center rounded-[3px] border border-linea text-xs text-acero">
                                Sin saldo
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    )
                  })}
                </div>
              </>
            )}
          </section>
        </div>

        <aside ref={detailRef} className="min-w-0 scroll-mt-24 xl:sticky xl:top-8">
          <CuentaCliente
            cuenta={cuenta}
            loading={cuentaLoading}
            canPay={canPay}
            onPagar={setPayingSale}
            onClose={() => setSelectedId(null)}
          />
        </aside>
      </div>

      {payingSale ? (
        <PagoModal
          key={payingSale.id}
          venta={payingSale}
          onClose={() => setPayingSale(null)}
          onSave={handleSavePago}
          submitting={submitting}
        />
      ) : null}
    </div>
  )
}
