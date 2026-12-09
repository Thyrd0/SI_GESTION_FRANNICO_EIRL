import { useEffect, useMemo, useState } from 'react'
import { AlertTriangle, Banknote, CalendarDays, CheckCircle2, ClipboardCheck } from 'lucide-react'
import { Badge } from '../components/Badge'
import { apiMessage, rows } from '../api/client'
import { listCierres } from '../api/reparto'
import { isoDate, longDate, startOfToday } from '../lib/dates'
import { money, number } from '../lib/format'

function normalizeCierre(item) {
  return {
    ...item,
    totalVentas: Number(item.total_ventas || 0),
    totalEfectivo: Number(item.total_efectivo || 0),
    totalYape: Number(item.total_yape || 0),
    totalFise: Number(item.total_fise_pendiente || 0),
    totalFiado: Number(item.total_fiado || 0),
    efectivoEntregado: Number(item.efectivo_entregado || 0),
    diferencia: Number(item.diferencia || 0),
  }
}

function Summary({ label, value, note, tone = 'default' }) {
  const toneClass =
    tone === 'warning' ? 'text-flame' : tone === 'positive' ? 'text-pino' : 'text-tinta'
  return (
    <div className="rounded-[3px] border border-linea bg-papel p-4">
      <p className="eyebrow">{label}</p>
      <p className={`mt-2 font-display text-2xl font-bold tabular-nums ${toneClass}`}>{value}</p>
      {note ? <p className="mt-1 text-xs text-acero">{note}</p> : null}
    </div>
  )
}

function CierreCard({ cierre, amount, note, onAmountChange, onNoteChange, onSubmit, submitting }) {
  const conciliado = cierre.estado === 'CONCILIADO'
  const diferencia = conciliado ? cierre.diferencia : null
  const diferenciaLabel =
    diferencia === null ? 'Pendiente de verificar' : diferencia === 0 ? 'Cuadrado' : 'Con diferencia'

  return (
    <article className="overflow-hidden rounded-[3px] border border-linea bg-papel">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-linea px-4 py-4 sm:px-5">
        <div>
          <p className="eyebrow">Repartidor</p>
          <h2 className="mt-1 font-display text-xl font-bold text-tinta">{cierre.repartidor_nombre}</h2>
        </div>
        <Badge tone={conciliado ? 'green' : 'amber'} dot>
          {conciliado ? 'Conciliado' : 'Pendiente'}
        </Badge>
      </header>

      <dl className="grid grid-cols-2 gap-px bg-linea sm:grid-cols-3">
        {[
          ['Ventas', money(cierre.totalVentas)],
          ['Efectivo esperado', money(cierre.totalEfectivo)],
          ['Yape', money(cierre.totalYape)],
          ['FISE pendiente', money(cierre.totalFise)],
          ['Fiado', money(cierre.totalFiado)],
          [
            diferenciaLabel,
            diferencia === null ? '—' : money(diferencia),
          ],
        ].map(([label, value]) => (
          <div key={label} className="bg-papel px-4 py-3">
            <dt className="text-xs text-acero">{label}</dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums text-tinta">{value}</dd>
          </div>
        ))}
      </dl>

      {conciliado ? (
        <div className="flex items-start gap-2 border-t border-linea bg-pino-soft/50 px-4 py-3 text-sm text-pino sm:px-5">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>
            Efectivo recibido: <strong>{money(cierre.efectivoEntregado)}</strong>
            {cierre.observaciones ? <span className="block pt-1 text-xs">{cierre.observaciones}</span> : null}
          </p>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-3 border-t border-linea bg-hueso/60 p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] sm:items-end">
            <label>
              <span className="field-label">Efectivo recibido del repartidor</span>
              <input
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                required
                value={amount}
                onChange={(event) => onAmountChange(event.target.value)}
                placeholder={`Esperado: ${cierre.totalEfectivo.toFixed(2)}`}
                className="field-control"
                aria-label={`Efectivo recibido de ${cierre.repartidor_nombre}`}
              />
            </label>
            <label>
              <span className="field-label">Observación (opcional)</span>
              <input
                type="text"
                value={note}
                onChange={(event) => onNoteChange(event.target.value)}
                placeholder="Motivo de diferencia u otra novedad"
                className="field-control"
              />
            </label>
            <button type="submit" disabled={submitting} className="btn-primary min-h-11 w-full sm:w-auto">
              <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
              Conciliar
            </button>
          </div>
        </form>
      )}
    </article>
  )
}

export function CierresCaja({ repartidores = [], onConciliar, submitting = false }) {
  const [fecha, setFecha] = useState(() => isoDate(startOfToday()))
  const [repartidor, setRepartidor] = useState('')
  const [cierres, setCierres] = useState([])
  const [montos, setMontos] = useState({})
  const [observaciones, setObservaciones] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const response = await listCierres({
          fecha,
          ...(repartidor ? { repartidor } : {}),
          page_size: 200,
        })
        if (active) {
          const items = rows(response.data).map(normalizeCierre)
          setCierres(items)
          setMontos(Object.fromEntries(items.map((item) => [item.id, ''])))
          setObservaciones(Object.fromEntries(items.map((item) => [item.id, item.observaciones || ''])))
        }
      } catch (requestError) {
        if (active) setError(apiMessage(requestError, 'No se pudieron cargar los cierres de caja.'))
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
  }, [fecha, repartidor])

  const resumen = useMemo(
    () =>
      cierres.reduce(
        (total, cierre) => {
          total.ventas += cierre.totalVentas
          total.efectivoEsperado += cierre.totalEfectivo
          total.yape += cierre.totalYape
          total.fise += cierre.totalFise
          total.fiado += cierre.totalFiado
          if (cierre.estado === 'CONCILIADO') {
            total.conciliados += 1
            total.efectivoRecibido += cierre.efectivoEntregado
            total.diferencia += cierre.diferencia
          } else {
            total.pendientes += 1
          }
          return total
        },
        {
          ventas: 0,
          efectivoEsperado: 0,
          efectivoRecibido: 0,
          yape: 0,
          fise: 0,
          fiado: 0,
          diferencia: 0,
          pendientes: 0,
          conciliados: 0,
        },
      ),
    [cierres],
  )

  async function handleSubmit(cierre, event) {
    event.preventDefault()
    const efectivo = montos[cierre.id]?.trim()
    if (!efectivo || !Number.isFinite(Number(efectivo)) || Number(efectivo) < 0) {
      setError('Ingresa un monto de efectivo recibido válido para conciliar.')
      return
    }
    setError('')
    const result = await onConciliar(cierre.id, {
      efectivo_entregado: efectivo,
      observaciones: observaciones[cierre.id] || '',
    })
    if (result) {
      const updated = normalizeCierre(result)
      setCierres((current) => current.map((item) => (item.id === updated.id ? updated : item)))
    }
  }

  return (
    <div className="space-y-6 pb-12" aria-busy={loading}>
      <header className="border-b border-linea pb-5">
        <p className="eyebrow">Gestión del dueño · Solo administrador</p>
        <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-tinta sm:text-4xl">
          Cierre de caja
        </h1>
        <p className="mt-2 max-w-[68ch] text-sm leading-relaxed text-acero">
          Revisa lo declarado por cada repartidor, registra el efectivo recibido y deja constancia de cualquier diferencia.
          Yape, FISE y fiado se muestran como referencia; no forman parte del efectivo a rendir.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Resumen de cierres">
        <Summary label="Ventas del día" value={money(resumen.ventas)} />
        <Summary label="Efectivo esperado" value={money(resumen.efectivoEsperado)} />
        <Summary
          label="Efectivo recibido"
          value={money(resumen.efectivoRecibido)}
          note={`${number(resumen.conciliados)} cierres conciliados`}
        />
        <Summary
          label="Pendientes de conciliar"
          value={number(resumen.pendientes)}
          note={`Diferencia conciliada: ${money(resumen.diferencia)}`}
          tone={resumen.pendientes ? 'warning' : 'positive'}
        />
      </section>

      <section className="flex flex-col gap-3 rounded-[3px] border border-linea bg-papel p-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <label htmlFor="cierre-fecha" className="field-label">Fecha de operación</label>
          <div className="relative">
            <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" aria-hidden="true" />
            <input
              id="cierre-fecha"
              type="date"
              value={fecha}
              onChange={(event) => setFecha(event.target.value)}
              className="field-control pl-10"
            />
          </div>
          {fecha ? <p className="mt-1 text-xs text-acero">{longDate(fecha)}</p> : null}
        </div>
        <div>
          <label htmlFor="cierre-repartidor" className="field-label">Repartidor</label>
          <select
            id="cierre-repartidor"
            value={repartidor}
            onChange={(event) => setRepartidor(event.target.value)}
            className="field-control"
          >
            <option value="">Todos los repartidores</option>
            {repartidores.map((item) => (
              <option key={item.id} value={item.id}>
                {item.nombre_completo || item.username}
              </option>
            ))}
          </select>
        </div>
      </section>

      {error ? (
        <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">
          <AlertTriangle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          {error}
        </p>
      ) : null}

      {loading ? (
        <p className="py-10 text-center text-sm text-acero">Cargando cierres de caja…</p>
      ) : cierres.length === 0 ? (
        <div className="rounded-[3px] border border-dashed border-linea bg-papel px-5 py-12 text-center">
          <Banknote className="mx-auto h-8 w-8 text-acero/60" aria-hidden="true" />
          <p className="mt-3 font-semibold text-tinta">No hay cierres registrados para esta fecha</p>
          <p className="mt-1 text-sm text-acero">Los cierres aparecerán cuando los repartidores terminen su ruta.</p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-bold text-tinta">Cierres por repartidor</h2>
            <span className="text-xs text-acero">{number(cierres.length)} registros</span>
          </div>
          {cierres.map((cierre) => (
            <CierreCard
              key={cierre.id}
              cierre={cierre}
              amount={montos[cierre.id] || ''}
              note={observaciones[cierre.id] || ''}
              onAmountChange={(value) => setMontos((current) => ({ ...current, [cierre.id]: value }))}
              onNoteChange={(value) =>
                setObservaciones((current) => ({ ...current, [cierre.id]: value }))
              }
              onSubmit={(event) => handleSubmit(cierre, event)}
              submitting={submitting}
            />
          ))}
        </div>
      )}
    </div>
  )
}
