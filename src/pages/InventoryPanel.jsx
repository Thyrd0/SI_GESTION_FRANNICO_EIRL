import { useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  PackageOpen,
  Plus,
  Search,
  TriangleAlert,
  X,
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { CylinderGlyph } from '../components/CylinderGlyph'
import { MovementModal } from '../components/MovementModal'
import { PRODUCTS } from '../data/mock'
import { longDate, startOfToday, timeLabel } from '../lib/dates'
import { number } from '../lib/format'

function StockTile({ label, value, hint, tone, glyphTone }) {
  return (
    <div className="bg-papel p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-acero">{label}</p>
          <p className={`mt-2 font-display text-5xl font-bold leading-none tracking-[-0.04em] tabular-nums ${tone}`}>
            {number(value)}
          </p>
          <p className="mt-3 text-[11px] leading-snug text-acero">{hint}</p>
        </div>
        <CylinderGlyph className={`h-16 w-10 shrink-0 ${glyphTone}`} />
      </div>
    </div>
  )
}

export function InventoryPanel({ inventory, movements, onRegisterMovement }) {
  const [search, setSearch] = useState('')
  const [brand, setBrand] = useState('todas')
  const [type, setType] = useState('todos')
  const [movementOpen, setMovementOpen] = useState(false)

  const rows = useMemo(
    () =>
      inventory
        .map((item) => ({
          ...item,
          product: PRODUCTS.find((product) => product.id === item.productoId),
        }))
        .filter((row) => row.product),
    [inventory],
  )

  const totals = useMemo(
    () =>
      rows.reduce(
        (acc, row) => ({
          llenos: acc.llenos + row.llenos,
          vacios: acc.vacios + row.vacios,
          prestados: acc.prestados + row.prestados,
        }),
        { llenos: 0, vacios: 0, prestados: 0 },
      ),
    [rows],
  )

  const filteredRows = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return rows.filter((row) => {
      const matchesSearch =
        !needle ||
        row.product.marca.toLowerCase().includes(needle) ||
        row.product.nombre.toLowerCase().includes(needle) ||
        row.product.tipo.toLowerCase().includes(needle)
      const matchesBrand = brand === 'todas' || row.product.marca === brand
      const matchesType = type === 'todos' || row.product.tipo === type
      return matchesSearch && matchesBrand && matchesType
    })
  }, [rows, search, brand, type])

  const filteredTotals = filteredRows.reduce(
    (acc, row) => ({
      llenos: acc.llenos + row.llenos,
      vacios: acc.vacios + row.vacios,
      prestados: acc.prestados + row.prestados,
    }),
    { llenos: 0, vacios: 0, prestados: 0 },
  )

  const totalUnits = totals.llenos + totals.vacios + totals.prestados
  const lowStock = rows.filter((row) => row.llenos <= 10).sort((a, b) => a.llenos - b.llenos)
  const hasFilters = search.trim() !== '' || brand !== 'todas' || type !== 'todos'

  return (
    <>
      <header className="flex flex-col gap-5 border-b border-linea pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-acero">{longDate(startOfToday())}</p>
          <h1 className="mt-1 font-display text-[38px] font-bold leading-[0.95] tracking-[-0.045em] text-tinta sm:text-5xl">
            Panel de inventario
          </h1>
          <p className="mt-3 max-w-[58ch] text-sm leading-relaxed text-acero">
            Stock de balones por marca, tipo y tamaño. Los préstamos se cuentan aparte de los llenos y vacíos.
          </p>
        </div>
        <button type="button" onClick={() => setMovementOpen(true)} className="btn-primary h-12 shrink-0">
          <Plus className="h-5 w-5" />
          Registrar movimiento
        </button>
      </header>

      <section aria-labelledby="stock-total" className="mt-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 id="stock-total" className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">
              Stock total
            </h2>
            <p className="mt-0.5 text-xs text-acero">{number(totalUnits)} balones en el sistema</p>
          </div>
          <Badge tone="blue">{number(totalUnits)} unidades</Badge>
        </div>

        <div className="mt-3 grid gap-px overflow-hidden rounded-[3px] border border-linea bg-linea sm:grid-cols-3">
          <StockTile
            label="Llenos"
            value={totals.llenos}
            hint="Listos para salir a reparto."
            tone="text-lpg"
            glyphTone="text-lpg"
          />
          <StockTile
            label="Vacíos"
            value={totals.vacios}
            hint="Esperando retorno a planta."
            tone="text-acero"
            glyphTone="text-acero/70"
          />
          <StockTile
            label="Prestados"
            value={totals.prestados}
            hint="Fuera del almacén sin vacío."
            tone="text-flame"
            glyphTone="text-flame"
          />
        </div>

        <div className="mt-3">
          <div className="flex h-3 overflow-hidden rounded-[1px] bg-linea" aria-hidden="true">
            <span className="bg-lpg" style={{ width: `${(totals.llenos / totalUnits) * 100}%` }} />
            <span className="bg-acero/50" style={{ width: `${(totals.vacios / totalUnits) * 100}%` }} />
            <span className="bg-flame" style={{ width: `${(totals.prestados / totalUnits) * 100}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-[11px] text-acero">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 bg-lpg" /> Llenos {number(totals.llenos)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 bg-acero/50" /> Vacíos {number(totals.vacios)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 bg-flame" /> Prestados {number(totals.prestados)}
            </span>
          </div>
        </div>
      </section>

      <section className="mt-8" aria-labelledby="detalle-inventario">
        <div className="flex flex-col gap-3 border-b border-linea pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 id="detalle-inventario" className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">
              Detalle por producto
            </h2>
            <p className="mt-0.5 text-xs text-acero">
              {filteredRows.length} de {rows.length} productos
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar producto"
                aria-label="Buscar producto"
                className="h-11 w-full rounded-[3px] border border-linea bg-papel pl-9 pr-3 text-sm text-tinta placeholder:text-acero focus:border-lpg focus:ring-2 focus:ring-lpg/20 sm:w-52"
              />
            </div>
            <div className="relative">
              <select
                value={brand}
                onChange={(event) => setBrand(event.target.value)}
                aria-label="Filtrar por marca"
                className="h-11 w-full appearance-none rounded-[3px] border border-linea bg-papel pl-3 pr-9 text-sm font-medium text-tinta focus:border-lpg focus:ring-2 focus:ring-lpg/20 sm:w-36"
              >
                <option value="todas">Todas las marcas</option>
                <option value="Solgas">Solgas</option>
                <option value="Masgas">Masgas</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
            </div>
            <div className="relative">
              <select
                value={type}
                onChange={(event) => setType(event.target.value)}
                aria-label="Filtrar por tipo"
                className="h-11 w-full appearance-none rounded-[3px] border border-linea bg-papel pl-3 pr-9 text-sm font-medium text-tinta focus:border-lpg focus:ring-2 focus:ring-lpg/20 sm:w-32"
              >
                <option value="todos">Todo tipo</option>
                <option value="MG">MG</option>
                <option value="PG">PG</option>
                <option value="SG">SG</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
            </div>
            {hasFilters ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setBrand('todas')
                  setType('todos')
                }}
                className="btn-quiet h-11 shrink-0 px-2 text-xs"
              >
                <X className="h-3.5 w-3.5" />
                Limpiar
              </button>
            ) : null}
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="mt-4 rounded-[3px] border border-dashed border-linea bg-papel px-6 py-12 text-center">
            <PackageOpen className="mx-auto h-8 w-8 text-acero" />
            <p className="mt-3 font-display text-lg font-bold text-tinta">No hay productos con esos filtros</p>
            <p className="mt-1 text-sm text-acero">Prueba con otra marca, tipo o palabra.</p>
          </div>
        ) : (
          <>
            <div className="mt-4 hidden overflow-x-auto rounded-[3px] border border-linea bg-papel lg:block">
              <table className="w-full min-w-[720px] text-left">
                <caption className="sr-only">Inventario de balones por marca, tipo y tamaño</caption>
                <thead className="border-b border-linea bg-neblina/60 text-xs font-semibold text-acero">
                  <tr>
                    <th scope="col" className="px-5 py-3">Marca</th>
                    <th scope="col" className="px-4 py-3">Tipo</th>
                    <th scope="col" className="px-4 py-3">Tamaño</th>
                    <th scope="col" className="px-4 py-3 text-right">Llenos</th>
                    <th scope="col" className="px-4 py-3 text-right">Vacíos</th>
                    <th scope="col" className="px-4 py-3 text-right">Prestados</th>
                    <th scope="col" className="px-5 py-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {filteredRows.map((row) => (
                    <tr key={row.productoId} className="transition-colors hover:bg-hueso/70">
                      <td className="px-5 py-3.5 text-sm font-semibold text-tinta">{row.product.marca}</td>
                      <td className="px-4 py-3.5">
                        <Badge tone="neutral">{row.product.tipo}</Badge>
                      </td>
                      <td className="px-4 py-3.5 text-sm text-acero">{row.product.tamano}</td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="font-display text-base font-bold tabular-nums text-lpg">{number(row.llenos)}</span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span className="font-display text-base font-bold tabular-nums text-acero">{number(row.vacios)}</span>
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <span
                          className={`font-display text-base font-bold tabular-nums ${
                            row.prestados > 0 ? 'text-flame' : 'text-acero'
                          }`}
                        >
                          {number(row.prestados)}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right text-xs tabular-nums text-acero">
                        {number(row.llenos + row.vacios + row.prestados)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-linea bg-hueso">
                  <tr>
                    <th scope="row" colSpan="3" className="px-5 py-3 text-left text-xs font-semibold text-acero">
                      {hasFilters ? 'Total filtrado' : 'Total'}
                    </th>
                    <td className="px-4 py-3 text-right font-display text-base font-bold tabular-nums text-lpg">
                      {number(filteredTotals.llenos)}
                    </td>
                    <td className="px-4 py-3 text-right font-display text-base font-bold tabular-nums text-acero">
                      {number(filteredTotals.vacios)}
                    </td>
                    <td className="px-4 py-3 text-right font-display text-base font-bold tabular-nums text-flame">
                      {number(filteredTotals.prestados)}
                    </td>
                    <td className="px-5 py-3 text-right text-xs font-semibold tabular-nums text-acero">
                      {number(filteredTotals.llenos + filteredTotals.vacios + filteredTotals.prestados)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="mt-4 space-y-3 lg:hidden">
              {filteredRows.map((row) => (
                <article key={row.productoId} className="overflow-hidden rounded-[3px] border border-linea bg-papel">
                  <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3">
                    <div>
                      <p className="text-sm font-semibold text-tinta">{row.product.marca}</p>
                      <p className="mt-0.5 text-xs text-acero">Balón de {row.product.tamano}</p>
                    </div>
                    <Badge tone="neutral">{row.product.tipo}</Badge>
                  </div>
                  <div className="grid grid-cols-3 divide-x divide-linea">
                    <div className="px-3 py-3">
                      <p className="text-[10px] text-acero">Llenos</p>
                      <p className="mt-1 font-display text-xl font-bold tabular-nums text-lpg">{row.llenos}</p>
                    </div>
                    <div className="px-3 py-3">
                      <p className="text-[10px] text-acero">Vacíos</p>
                      <p className="mt-1 font-display text-xl font-bold tabular-nums text-acero">{row.vacios}</p>
                    </div>
                    <div className="px-3 py-3">
                      <p className="text-[10px] text-acero">Prestados</p>
                      <p className={`mt-1 font-display text-xl font-bold tabular-nums ${row.prestados ? 'text-flame' : 'text-acero'}`}>
                        {row.prestados}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      <div className="mt-8 grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <section className="overflow-hidden rounded-[3px] border border-linea bg-papel" aria-labelledby="movimientos">
          <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-4 sm:px-5">
            <div>
              <h2 id="movimientos" className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">
                Movimientos recientes
              </h2>
              <p className="mt-0.5 text-xs text-acero">Entradas y salidas registradas hoy.</p>
            </div>
            <Badge tone="blue">{movements.length}</Badge>
          </div>

          {movements.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <PackageOpen className="mx-auto h-7 w-7 text-acero" />
              <p className="mt-2 text-sm font-semibold text-tinta">Sin movimientos hoy</p>
              <p className="mt-1 text-xs text-acero">Registra un ingreso o salida para empezar.</p>
            </div>
          ) : (
            <div className="divide-y divide-linea">
              {movements.slice(0, 5).map((movement) => {
                const product = PRODUCTS.find((item) => item.id === movement.productoId)
                const entry = movement.tipo === 'INGRESO'
                return (
                  <div key={movement.id} className="flex gap-3 px-4 py-3.5 sm:px-5">
                    <span
                      className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full ${
                        entry ? 'bg-lpg-soft text-lpg' : 'bg-flame/10 text-flame'
                      }`}
                    >
                      {entry ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-sm font-semibold text-tinta">
                          {movement.cantidad} {movement.estadoBalon === 'lleno' ? 'llenos' : 'vacíos'} de {product?.nombre}
                        </p>
                        <Badge tone={entry ? 'blue' : 'red'}>{entry ? 'Ingreso' : 'Salida'}</Badge>
                      </div>
                      <p className="mt-1 text-xs leading-snug text-acero">
                        {movement.motivo || 'Sin motivo'} {movement.usuario}, {timeLabel(movement.fecha)}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        <section className="overflow-hidden rounded-[3px] border border-linea bg-papel" aria-labelledby="reponer">
          <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-4">
            <div>
              <h2 id="reponer" className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">
                Reponer pronto
              </h2>
              <p className="mt-0.5 text-xs text-acero">Productos con 10 llenos o menos.</p>
            </div>
            <Badge tone={lowStock.length ? 'amber' : 'green'}>{lowStock.length}</Badge>
          </div>

          {lowStock.length === 0 ? (
            <div className="flex items-center gap-3 px-4 py-8">
              <Check className="h-6 w-6 shrink-0 text-pino" />
              <p className="text-sm leading-relaxed text-acero">Todo el stock está por encima del mínimo.</p>
            </div>
          ) : (
            <div className="divide-y divide-linea">
              {lowStock.map((row) => (
                <div key={row.productoId} className="px-4 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-tinta">
                        {row.product.marca} {row.product.tamano}
                      </p>
                      <p className="mt-0.5 text-[11px] text-acero">Tipo {row.product.tipo}</p>
                    </div>
                    <span className={`font-display text-lg font-bold tabular-nums ${row.llenos <= 5 ? 'text-flame' : 'text-brass'}`}>
                      {row.llenos}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-[1px] bg-neblina">
                    <span
                      className={`block h-full ${row.llenos <= 5 ? 'bg-flame' : 'bg-brass'}`}
                      style={{ width: `${Math.min((row.llenos / 10) * 100, 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
          <div className="flex gap-2.5 border-t border-linea bg-hueso px-4 py-3 text-acero">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-[11px] leading-relaxed">Coordina el pedido a planta antes de la ruta de la tarde.</p>
          </div>
        </section>
      </div>

      {movementOpen ? (
        <MovementModal
          inventory={inventory}
          onClose={() => setMovementOpen(false)}
          onSave={(payload) => {
            onRegisterMovement(payload)
            setMovementOpen(false)
          }}
        />
      ) : null}
    </>
  )
}
