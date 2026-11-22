import { useMemo, useState } from 'react'
import { Check, MessageSquareText, Search, Ticket, Wallet } from 'lucide-react'
import { Badge } from '../components/Badge'
import { Tabs } from '../components/Tabs'
import { longDate, shortDate, startOfToday } from '../lib/dates'
import { money } from '../lib/format'

const TABS = [
  { id: 'pendiente', label: 'Pendientes' },
  { id: 'conciliado', label: 'Conciliados' },
  { id: 'todos', label: 'Todos' },
]

export function FiseInbox({ vales, onConciliate, submitting = false }) {
  const [tab, setTab] = useState('pendiente')
  const [query, setQuery] = useState('')

  const pending = vales.filter((vale) => vale.estado === 'pendiente')
  const conciliated = vales.filter((vale) => vale.estado === 'conciliado')
  const pendingAmount = pending.reduce((sum, vale) => sum + vale.monto, 0)
  const conciliatedToday = conciliated.length

  const counts = { pendiente: pending.length, conciliado: conciliated.length, todos: vales.length }
  const tabItems = TABS.map((item) => ({ ...item, count: counts[item.id] }))

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return vales
      .filter((vale) => tab === 'todos' || vale.estado === tab)
      .filter(
        (vale) =>
          !needle ||
          vale.cliente.toLowerCase().includes(needle) ||
          vale.numero.toLowerCase().includes(needle) ||
          vale.venta.toLowerCase().includes(needle),
      )
      .sort((a, b) => b.fecha.localeCompare(a.fecha) || b.numero.localeCompare(a.numero))
  }, [vales, tab, query])

  return (
    <>
      <header className="flex flex-col gap-6 border-b border-linea pb-6 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="text-sm font-medium text-acero">{longDate(startOfToday())}</p>
          <h1 className="mt-1 font-display text-[38px] font-bold leading-[0.95] tracking-[-0.045em] text-tinta sm:text-5xl">
            Bandeja de vales FISE
          </h1>
          <p className="mt-3 max-w-[60ch] text-sm leading-relaxed text-acero">
            Cada vale cubre S/ 20.00. Primero se registra como pago y queda pendiente hasta que el SMS de afiliación
            llegue al dueño.
          </p>
        </div>

        <div className="flex w-full items-stretch overflow-hidden rounded-[3px] border border-linea bg-papel xl:w-auto xl:min-w-[380px]">
          <div className="w-1.5 shrink-0 bg-brass" aria-hidden="true" />
          <div className="min-w-0 flex-1 px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-brass">
              <Wallet className="h-4 w-4" />
              Por conciliar
            </div>
            <p className="mt-1 font-display text-3xl font-bold leading-none tracking-[-0.03em] tabular-nums text-tinta">
              {money(pendingAmount)}
            </p>
            <p className="mt-1.5 text-xs text-acero">
              {pending.length} {pending.length === 1 ? 'vale espera' : 'vales esperan'} el SMS del dueño.
            </p>
          </div>
          <div className="hidden w-px border-l border-dashed border-linea sm:block" aria-hidden="true" />
          <div className="hidden shrink-0 flex-col justify-center px-5 sm:flex">
            <p className="text-[11px] text-acero">Conciliados</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-tinta">{conciliatedToday}</p>
            <p className="mt-0.5 text-[10px] text-acero">en la bandeja</p>
          </div>
        </div>
      </header>

      <div className="mt-5 flex gap-3 rounded-[3px] border border-lpg/20 bg-lpg-soft/60 px-4 py-3 text-lpg-dark">
        <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="text-xs leading-relaxed">
          La bandeja lee únicamente pagos registrados con método FISE. Marca un vale solo cuando el SMS
          de afiliación esté confirmado; el canje puede ocurrir unas horas después.
        </p>
      </div>

      <section className="mt-6" aria-labelledby="lista-vales">
        <div className="flex flex-col gap-3 border-b border-linea pb-3 sm:flex-row sm:items-end sm:justify-between">
          <Tabs
            idPrefix="fise"
            items={tabItems}
            value={tab}
            onChange={setTab}
            label="Estado de vales FISE"
            className="flex gap-1 overflow-x-auto"
          />

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar cliente, vale o venta"
              aria-label="Buscar vale FISE"
              className="h-11 w-full rounded-[3px] border border-linea bg-papel pl-9 pr-3 text-sm text-tinta placeholder:text-acero focus:border-lpg focus:ring-2 focus:ring-lpg/20 sm:w-64"
            />
          </div>
        </div>

        <div
          id="fise-panel"
          role="tabpanel"
          aria-labelledby={`fise-tab-${tab}`}
          className="outline-none"
        >
        {filtered.length === 0 ? (
          <div className="mt-4 rounded-[3px] border border-dashed border-linea bg-papel px-6 py-14 text-center">
            <Ticket className="mx-auto h-8 w-8 text-acero" />
            <p className="mt-3 font-display text-lg font-bold text-tinta">
              {tab === 'pendiente' ? 'No hay vales pendientes' : 'No se encontraron vales'}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-acero">
              {tab === 'pendiente'
                ? 'Todo lo registrado ya está conciliado.'
                : 'Prueba con otro nombre, número de vale o venta.'}
            </p>
          </div>
        ) : (
          <>
            <div className="mt-4 hidden overflow-x-auto rounded-[3px] border border-linea bg-papel lg:block">
              <table className="w-full min-w-[880px] text-left">
                <caption className="sr-only">Vales FISE registrados y su estado de conciliación</caption>
                <thead className="border-b border-linea bg-neblina/60 text-xs font-semibold text-acero">
                  <tr>
                    <th scope="col" className="px-5 py-3">Fecha</th>
                    <th scope="col" className="px-4 py-3">Cliente</th>
                    <th scope="col" className="px-4 py-3">Número de vale</th>
                    <th scope="col" className="px-4 py-3">Venta</th>
                    <th scope="col" className="px-4 py-3 text-right">Monto</th>
                    <th scope="col" className="px-4 py-3">Estado</th>
                    <th scope="col" className="px-5 py-3 text-right">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {filtered.map((vale) => (
                    <tr key={vale.id} className="transition-colors hover:bg-hueso/70">
                      <td className="whitespace-nowrap px-5 py-3.5 text-sm text-acero">{shortDate(vale.fecha)}</td>
                      <td className="px-4 py-3.5 text-sm font-semibold text-tinta">{vale.cliente}</td>
                      <td className="px-4 py-3.5">
                        <span className="text-sm font-semibold tabular-nums text-tinta">{vale.numero}</span>
                      </td>
                      <td className="px-4 py-3.5 text-sm tabular-nums text-acero">{vale.venta}</td>
                      <td className="px-4 py-3.5 text-right text-sm font-semibold tabular-nums text-tinta">
                        {money(vale.monto)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge tone={vale.estado === 'pendiente' ? 'amber' : 'green'} dot>
                          {vale.estado === 'pendiente' ? 'Pendiente' : 'Conciliado'}
                        </Badge>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {vale.estado === 'pendiente' ? (
                          <button
                            type="button"
                            onClick={() => onConciliate(vale.id)}
                            disabled={submitting}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-[3px] border border-lpg/25 bg-lpg-soft px-3 text-xs font-semibold text-lpg-dark transition-colors hover:border-lpg/50 hover:bg-lpg/10 disabled:opacity-50"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Marcar como conciliado
                          </button>
                        ) : (
                          <span className="inline-flex flex-col items-end gap-0.5 text-xs text-pino">
                            <span className="inline-flex items-center gap-1 font-semibold">
                              <Check className="h-3.5 w-3.5" /> Conciliado
                            </span>
                            {vale.conciliadoPor ? (
                              <span className="text-[10px] font-normal text-acero">
                                Por {vale.conciliadoPor}
                              </span>
                            ) : null}
                            {vale.fechaConciliacion ? (
                              <span className="text-[10px] font-normal text-acero">
                                {shortDate(vale.fechaConciliacion)}
                              </span>
                            ) : null}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4 space-y-3 lg:hidden">
              {filtered.map((vale) => (
                <article key={vale.id} className="overflow-hidden rounded-[3px] border border-linea bg-papel">
                  <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-2.5">
                    <span className="text-xs font-medium text-acero">{shortDate(vale.fecha)}</span>
                    <Badge tone={vale.estado === 'pendiente' ? 'amber' : 'green'} dot>
                      {vale.estado === 'pendiente' ? 'Pendiente' : 'Conciliado'}
                    </Badge>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="text-sm font-semibold leading-tight text-tinta">{vale.cliente}</h2>
                        <p className="mt-1 text-xs text-acero">
                          Vale {vale.numero}, venta {vale.venta}
                        </p>
                      </div>
                      <p className="shrink-0 font-display text-xl font-bold tabular-nums text-tinta">{money(vale.monto)}</p>
                    </div>
                    {vale.estado === 'pendiente' ? (
                      <button
                        type="button"
                        onClick={() => onConciliate(vale.id)}
                        disabled={submitting}
                        className="btn-primary mt-3 h-11 w-full text-sm disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" />
                        Marcar como conciliado
                      </button>
                    ) : (
                      <div className="mt-3 text-xs text-pino">
                        <p className="flex items-center gap-1.5 font-semibold">
                          <Check className="h-3.5 w-3.5" />
                          Conciliado
                        </p>
                        <p className="mt-0.5 text-[11px] text-acero">
                          {vale.conciliadoPor ? `Por ${vale.conciliadoPor}` : 'SMS confirmado'}
                          {vale.fechaConciliacion ? ` · ${shortDate(vale.fechaConciliacion)}` : ''}
                        </p>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
        </div>
      </section>
    </>
  )
}
