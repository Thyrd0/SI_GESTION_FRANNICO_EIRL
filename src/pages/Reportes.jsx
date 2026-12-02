import { useMemo, useState } from 'react'
import { CalendarRange, Download, FileSpreadsheet, FileText, RotateCcw } from 'lucide-react'
import { Badge } from '../components/Badge'
import { Tabs } from '../components/Tabs'
import { isoDate, shortDate, startOfToday } from '../lib/dates'
import { money, number } from '../lib/format'
import { buildReport } from '../lib/reportes/builders'
import { AGRUPACIONES, PERIODOS, REPORTES, prepararDatos, rangoPeriodo } from '../lib/reportes/data'

const PREVIEW_ROWS = 12
const decimal = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const NUMERICOS = new Set(['money', 'number', 'int', 'decimal'])

function valorCelda(valor, columna) {
  if (valor === null || valor === undefined || valor === '') return '—'
  if (typeof valor === 'number') {
    if (columna.type === 'money') return money(valor)
    if (columna.type === 'decimal') return decimal.format(valor)
    if (NUMERICOS.has(columna.type)) return number(valor)
  }
  if (columna.type === 'date') return shortDate(valor, true)
  return String(valor)
}

function KpiTile({ kpi }) {
  return (
    <div className="rounded-[3px] border border-linea bg-papel px-4 py-3">
      <p className="eyebrow">{kpi.label}</p>
      <p className="mt-2 break-words font-display text-[24px] font-bold leading-tight tracking-[-0.03em] text-tinta tabular-nums">
        {kpi.value}
      </p>
      {kpi.note ? <p className="mt-1.5 text-xs leading-snug text-acero">{kpi.note}</p> : null}
    </div>
  )
}

function ReportTable({ seccion }) {
  const visibles = seccion.rows.slice(0, PREVIEW_ROWS)
  const minWidth = Math.max(640, seccion.columns.length * 118)

  return (
    <section className="mt-6 overflow-hidden rounded-[3px] border border-linea bg-papel">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea px-4 py-3">
        <h3 className="font-display text-lg font-bold text-tinta">{seccion.title}</h3>
        <Badge>{number(seccion.rows.length)} filas</Badge>
      </div>
      {seccion.note ? <p className="border-b border-linea bg-hueso/60 px-4 py-2 text-xs leading-relaxed text-acero">{seccion.note}</p> : null}

      {seccion.rows.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-acero">Sin datos para los filtros seleccionados.</p>
      ) : (
        <>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full text-left" style={{ minWidth }}>
              <caption className="sr-only">{seccion.title}</caption>
              <thead className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                <tr>
                  {seccion.columns.map((columna) => (
                    <th key={columna.key} scope="col" className={`px-4 py-3 ${NUMERICOS.has(columna.type) ? 'text-right' : ''}`}>
                      {columna.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {visibles.map((fila, index) => (
                  <tr key={index} className="hover:bg-hueso/70">
                    {seccion.columns.map((columna) => (
                      <td
                        key={columna.key}
                        className={`px-4 py-3 text-sm text-tinta ${NUMERICOS.has(columna.type) ? 'text-right tabular-nums' : ''}`}
                      >
                        {valorCelda(fila[columna.key], columna)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-linea lg:hidden">
            {visibles.map((fila, index) => (
              <article key={index} className="px-4 py-3">
                <dl className="grid grid-cols-1 gap-x-4 gap-y-1.5">
                  {seccion.columns.map((columna) => (
                    <div key={columna.key} className="flex items-start justify-between gap-3">
                      <dt className="text-xs font-semibold text-acero">{columna.label}</dt>
                      <dd className="max-w-[62%] break-words text-right text-sm text-tinta tabular-nums">
                        {valorCelda(fila[columna.key], columna)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </div>

          {seccion.rows.length > visibles.length ? (
            <p className="border-t border-linea bg-hueso/60 px-4 py-2.5 text-xs text-acero">
              Mostrando {visibles.length} de {number(seccion.rows.length)} filas. Los archivos exportados incluyen todas.
            </p>
          ) : null}
        </>
      )}
    </section>
  )
}

export function Reportes({
  products = [],
  inventory = [],
  sales = [],
  vales = [],
  loans = [],
  movements = [],
  orders = [],
  cierres = [],
  loading = false,
  onNotify,
}) {
  const hoy = startOfToday()
  const [desde, setDesde] = useState(() => rangoPeriodo('30d', hoy).desde)
  const [hasta, setHasta] = useState(() => rangoPeriodo('30d', hoy).hasta)
  const [periodo, setPeriodo] = useState('30d')
  const [repartidor, setRepartidor] = useState('')
  const [zona, setZona] = useState('')
  const [agrupacion, setAgrupacion] = useState('dia')
  const [reportId, setReportId] = useState('resumen')
  const [mensaje, setMensaje] = useState('')

  const repartidores = useMemo(() => {
    const nombres = new Set()
    const registros = [...sales, ...loans, ...orders, ...cierres]
    registros.forEach((item) => {
      if (item.repartidor) nombres.add(item.repartidor)
    })
    return [...nombres].sort((a, b) => a.localeCompare(b, 'es'))
  }, [sales, loans, orders, cierres])

  const zonas = useMemo(() => {
    const nombres = new Set(orders.map((pedido) => pedido.zona).filter(Boolean))
    return [...nombres].sort((a, b) => a.localeCompare(b, 'es'))
  }, [orders])

  const filtros = useMemo(
    () => ({ desde, hasta, repartidor, zona, agrupacion }),
    [desde, hasta, repartidor, zona, agrupacion],
  )
  const datos = useMemo(
    () => prepararDatos({ sales, vales, loans, movements, orders, cierres, inventory, products }, filtros),
    [sales, vales, loans, movements, orders, cierres, inventory, products, filtros],
  )
  const reporte = useMemo(() => buildReport(reportId, datos), [reportId, datos])
  const rangoInvalido = Boolean(desde && hasta && desde > hasta)

  const contexto = [
    `Del ${shortDate(desde, true)} al ${shortDate(hasta, true)}`,
    repartidor ? `Repartidor: ${repartidor}` : 'Todos los repartidores',
    zona ? `Zona: ${zona}` : 'Todas las zonas',
  ].join(' · ')

  function aplicarPeriodo(id) {
    const rango = rangoPeriodo(id, hoy)
    setPeriodo(id)
    setDesde(rango.desde)
    setHasta(rango.hasta)
    setMensaje('')
  }

  function limpiarFiltros() {
    aplicarPeriodo('30d')
    setRepartidor('')
    setZona('')
    setAgrupacion('dia')
    setReportId('resumen')
  }

  async function exportar(formato) {
    if (rangoInvalido) {
      const texto = 'Ajusta el rango: la fecha «Desde» no puede ser posterior a «Hasta».'
      setMensaje(texto)
      onNotify?.(texto, 'info')
      return
    }
    try {
      // Las librerías de PDF/Excel se cargan solo al descargar (el bundle inicial se mantiene ligero).
      const { exportarExcel, exportarPDF } = await import('../lib/reportes/export')
      if (formato === 'excel') exportarExcel(reporte, contexto)
      else exportarPDF(reporte, contexto)
      const texto = `Reporte ${formato === 'excel' ? 'Excel' : 'PDF'} descargado correctamente.`
      setMensaje(texto)
      onNotify?.(texto)
    } catch (error) {
      const texto = `No se pudo generar el ${formato === 'excel' ? 'Excel' : 'PDF'}: ${error?.message || 'error desconocido'}.`
      setMensaje(texto)
      onNotify?.(texto, 'info')
    }
  }

  return (
    <div className="pb-12" aria-busy={loading}>
      <header className="flex flex-col gap-5 border-b border-linea pb-6 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="eyebrow">Gestión del dueño</span>
            <span className="h-1 w-1 rounded-full bg-flame" aria-hidden="true" />
            <span className="text-xs text-acero">Solo administrador</span>
          </div>
          <h1 className="mt-2 font-display text-[38px] font-bold leading-[0.95] tracking-[-0.045em] text-tinta sm:text-5xl">
            Reportes
          </h1>
          <p className="mt-3 max-w-[70ch] text-sm leading-relaxed text-acero">
            Consulta y descarga los indicadores de ventas, cobranza, balones, vales FISE y caja para tomar decisiones.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <button type="button" className="btn-secondary w-full sm:w-auto" onClick={() => exportar('excel')} disabled={loading || rangoInvalido}>
            <FileSpreadsheet className="h-4 w-4 text-pino" aria-hidden="true" /> Excel
          </button>
          <button type="button" className="btn-primary w-full sm:w-auto" onClick={() => exportar('pdf')} disabled={loading || rangoInvalido}>
            <FileText className="h-4 w-4" aria-hidden="true" /> PDF
          </button>
        </div>
      </header>

      <section className="mt-5 rounded-[3px] border border-linea bg-papel" aria-label="Filtros de reportes">
        <div className="flex flex-wrap items-center gap-2 border-b border-linea px-4 py-3">
          <CalendarRange className="h-4 w-4 text-flame" aria-hidden="true" />
          <span className="eyebrow">Periodo rápido</span>
          <div className="flex flex-wrap gap-1.5">
            {PERIODOS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => aplicarPeriodo(item.id)}
                aria-pressed={periodo === item.id}
                className={`min-h-11 rounded-[3px] border px-3 text-sm font-semibold transition-colors ${
                  periodo === item.id
                    ? 'border-tinta bg-tinta text-hueso'
                    : 'border-linea bg-hueso text-acero hover:border-acero/50 hover:text-tinta'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 px-4 py-4 sm:grid-cols-2 xl:grid-cols-5">
          <div>
            <label className="field-label" htmlFor="reporte-desde">Desde</label>
            <input
              id="reporte-desde"
              type="date"
              className="field-control"
              value={desde}
              max={isoDate(hoy)}
              aria-invalid={rangoInvalido}
              onChange={(event) => {
                setDesde(event.target.value)
                setPeriodo('')
              }}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="reporte-hasta">Hasta</label>
            <input
              id="reporte-hasta"
              type="date"
              className="field-control"
              value={hasta}
              max={isoDate(hoy)}
              aria-invalid={rangoInvalido}
              onChange={(event) => {
                setHasta(event.target.value)
                setPeriodo('')
              }}
            />
          </div>
          <div>
            <label className="field-label" htmlFor="reporte-repartidor">Repartidor</label>
            <select
              id="reporte-repartidor"
              className="field-control"
              value={repartidor}
              onChange={(event) => setRepartidor(event.target.value)}
            >
              <option value="">Todos</option>
              {repartidores.map((nombre) => (
                <option key={nombre} value={nombre}>{nombre}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="reporte-zona">Zona</label>
            <select
              id="reporte-zona"
              className="field-control"
              value={zona}
              onChange={(event) => setZona(event.target.value)}
            >
              <option value="">Todas</option>
              {zonas.map((nombre) => (
                <option key={nombre} value={nombre}>{nombre}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label" htmlFor="reporte-agrupacion">Agrupar ventas por</label>
            <select
              id="reporte-agrupacion"
              className="field-control"
              value={agrupacion}
              onChange={(event) => setAgrupacion(event.target.value)}
            >
              {AGRUPACIONES.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea px-4 py-3">
          <div>
            <p className="text-xs leading-relaxed text-acero">{contexto}</p>
            {rangoInvalido ? (
              <p className="mt-1 text-xs font-semibold text-flame" role="alert">
                La fecha «Desde» no puede ser posterior a «Hasta».
              </p>
            ) : null}
          </div>
          <button type="button" className="btn-quiet" onClick={limpiarFiltros}>
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> Limpiar filtros
          </button>
        </div>
      </section>

      <div className="mt-5 overflow-x-auto">
        <Tabs
          idPrefix="reportes"
          label="Tipo de reporte"
          items={REPORTES.map((item) => ({ id: item.id, label: item.short }))}
          value={reportId}
          onChange={(id) => {
            setReportId(id)
            setMensaje('')
          }}
        />
      </div>

      {mensaje ? (
        <p className="mt-4 rounded-[3px] border border-lpg/25 bg-lpg-soft px-4 py-2.5 text-sm text-lpg-dark" role="status" aria-live="polite">
          {mensaje}
        </p>
      ) : null}

      <div
        id="reportes-panel"
        role="tabpanel"
        aria-labelledby={`reportes-tab-${reportId}`}
        className="mt-6"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-[-0.03em] text-tinta sm:text-3xl">{reporte.title}</h2>
            <p className="mt-2 max-w-[80ch] text-sm leading-relaxed text-acero">{reporte.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className="btn-secondary min-h-10 px-3 text-sm" onClick={() => exportar('excel')} disabled={loading || rangoInvalido}>
              <Download className="h-4 w-4" aria-hidden="true" /> Descargar Excel
            </button>
          </div>
        </div>

        {reporte.notes.length ? (
          <div className="mt-4 flex flex-wrap gap-2">
            {reporte.notes.map((nota) => (
              <Badge key={nota} tone="amber">{nota}</Badge>
            ))}
          </div>
        ) : null}

        {loading ? (
          <p className="mt-6 rounded-[3px] border border-linea bg-papel px-4 py-10 text-center text-sm text-acero">
            Cargando información de la sesión…
          </p>
        ) : (
          <>
            <div className="mt-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
              {reporte.kpis.map((kpi) => (
                <KpiTile key={kpi.label} kpi={kpi} />
              ))}
            </div>
            {reporte.sections.map((seccion) => (
              <ReportTable key={seccion.title} seccion={seccion} />
            ))}
          </>
        )}
      </div>
    </div>
  )
}
