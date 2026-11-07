import { useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  DollarSign,
  History,
  PackageOpen,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  TriangleAlert,
  X,
} from 'lucide-react'
import { Badge } from '../../components/Badge'
import { CylinderGlyph } from '../../components/CylinderGlyph'
import { Modal } from '../../components/Modal'
import { PRODUCTS } from '../../data/mock'
import { isoDate, longDate, shortDate, startOfToday, timeLabel } from '../../lib/dates'
import { money, number, parseMoney } from '../../lib/format'

function StatCard({ label, value, hint, tone, glyphTone }) {
  return (
    <div className="rounded-[3px] border border-linea bg-papel p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-acero">{label}</p>
          <p className={`mt-2 font-display text-4xl sm:text-5xl font-bold leading-none tracking-[-0.04em] tabular-nums ${tone}`}>
            {number(value)}
          </p>
          <p className="mt-2.5 text-xs text-acero">{hint}</p>
        </div>
        <CylinderGlyph className={`h-14 w-9 shrink-0 ${glyphTone}`} />
      </div>
    </div>
  )
}

export function PanelInventario({
  inventory: propInventory,
  products: propProducts,
  movements: propMovements,
  onRegisterMovement,
  onUpdatePrice,
}) {
  // Estado local con fallback a datos mock si no se pasan por props
  const [productList, setProductList] = useState(propProducts || PRODUCTS)
  const [inventoryList, setInventoryList] = useState(
    propInventory || [
      { productoId: 'solgas-mg-10', llenos: 42, vacios: 31, prestados: 8 },
      { productoId: 'solgas-pg-45', llenos: 12, vacios: 9, prestados: 2 },
      { productoId: 'solgas-sg-10', llenos: 18, vacios: 12, prestados: 3 },
      { productoId: 'masgas-mg-10', llenos: 26, vacios: 19, prestados: 5 },
      { productoId: 'masgas-sg-10', llenos: 14, vacios: 7, prestados: 3 },
      { productoId: 'masgas-pg-45', llenos: 16, vacios: 6, prestados: 2 },
    ]
  )
  const [priceHistory, setPriceHistory] = useState([
    { id: 1, productoId: 'solgas-mg-10', precio: 52.0, fechaInicio: '2026-08-01', fechaFin: '2026-09-30' },
    { id: 2, productoId: 'solgas-mg-10', precio: 55.0, fechaInicio: '2026-10-01', fechaFin: null },
    { id: 3, productoId: 'masgas-mg-10', precio: 48.0, fechaInicio: '2026-08-15', fechaFin: '2026-09-30' },
    { id: 4, productoId: 'masgas-mg-10', precio: 50.0, fechaInicio: '2026-10-01', fechaFin: null },
  ])

  const [search, setSearch] = useState('')
  const [brandFilter, setBrandFilter] = useState('todas')
  const [typeFilter, setTypeFilter] = useState('todos')

  // Modales
  const [movementModalOpen, setMovementModalOpen] = useState(false)
  const [priceModalOpen, setPriceModalOpen] = useState(false)
  const [selectedProductForPrice, setSelectedProductForPrice] = useState(null)

  // Sincronizar si cambian props externas
  const activeInventory = propInventory || inventoryList
  const activeProducts = propProducts || productList

  // Tabla unificada calculando el stock dinámico por producto
  const rows = useMemo(() => {
    return activeProducts.map((product) => {
      const stock = activeInventory.find((item) => item.productoId === product.id) || {
        llenos: 0,
        vacios: 0,
        prestados: 0,
      }
      return {
        product,
        llenos: stock.llenos,
        vacios: stock.vacios,
        prestados: stock.prestados,
        total: stock.llenos + stock.vacios + stock.prestados,
      }
    })
  }, [activeProducts, activeInventory])

  // Totales globales
  const totals = useMemo(() => {
    return rows.reduce(
      (acc, row) => ({
        llenos: acc.llenos + row.llenos,
        vacios: acc.vacios + row.vacios,
        prestados: acc.prestados + row.prestados,
        total: acc.total + row.total,
      }),
      { llenos: 0, vacios: 0, prestados: 0, total: 0 }
    )
  }, [rows])

  // Filtrado de productos en la tabla
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((row) => {
      const matchSearch =
        !q ||
        row.product.nombre.toLowerCase().includes(q) ||
        row.product.marca.toLowerCase().includes(q) ||
        row.product.tamano.toLowerCase().includes(q)
      const matchBrand = brandFilter === 'todas' || row.product.marca.toLowerCase() === brandFilter.toLowerCase()
      const matchType = typeFilter === 'todos' || row.product.tipo.toLowerCase() === typeFilter.toLowerCase()
      return matchSearch && matchBrand && matchType
    })
  }, [rows, search, brandFilter, typeFilter])

  // Handler para guardar nuevo movimiento
  function handleSaveMovement(data) {
    if (onRegisterMovement) {
      onRegisterMovement(data)
    } else {
      // Manejo local en caso de vista aislada
      setInventoryList((prev) =>
        prev.map((item) => {
          if (item.productoId !== data.productoId) return item
          const updated = { ...item }
          const delta = data.tipo === 'SALIDA' ? -data.cantidad : data.cantidad
          if (data.estadoBalon === 'lleno') {
            updated.llenos = Math.max(0, updated.llenos + delta)
          } else {
            updated.vacios = Math.max(0, updated.vacios + delta)
          }
          return updated
        })
      )
    }
    setMovementModalOpen(false)
  }

  // Handler para actualizar precio e histórico
  function handleSavePrice(productId, newPrice, effectiveDate) {
    const todayStr = effectiveDate || isoDate(startOfToday())
    const numPrice = Number(newPrice)

    if (onUpdatePrice) {
      onUpdatePrice(productId, numPrice, todayStr)
    } else {
      // Actualizar maestro local
      setProductList((prev) =>
        prev.map((prod) => (prod.id === productId ? { ...prod, precio: numPrice } : prod))
      )
      // Cerrar histórico anterior y agregar nuevo
      setPriceHistory((prev) => {
        const updated = prev.map((item) =>
          item.productoId === productId && !item.fechaFin ? { ...item, fechaFin: todayStr } : item
        )
        return [
          ...updated,
          {
            id: Date.now(),
            productoId: productId,
            precio: numPrice,
            fechaInicio: todayStr,
            fechaFin: null,
          },
        ]
      })
    }
    setPriceModalOpen(false)
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header con títulos y botones de acción principales */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-linea pb-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-acero">
            Módulo de Inventario / FranNico GLP
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-tinta">
            Control de Balones y Precios
          </h1>
          <p className="mt-1 text-sm text-acero">
            Stock dinámico calculado por movimientos físicos de patio y almacén (Chepén).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedProductForPrice(activeProducts[0])
              setPriceModalOpen(true)
            }}
            className="btn-secondary text-sm"
          >
            <DollarSign className="h-4 w-4 text-brass" />
            Actualizar Precios
          </button>

          <button
            type="button"
            onClick={() => setMovementModalOpen(true)}
            className="btn-primary text-sm"
          >
            <Plus className="h-4 w-4" />
            Registrar Movimiento
          </button>
        </div>
      </div>

      {/* Tarjetas superiores con KPIs globales */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Balones Llenos"
          value={totals.llenos}
          hint="Listos para despacho y venta inmediata"
          tone="text-lpg-dark"
          glyphTone="text-lpg fill-lpg"
        />
        <StatCard
          label="Total Balones Vacíos"
          value={totals.vacios}
          hint="Disponibles en almacén para enviar a envasar"
          tone="text-tinta"
          glyphTone="text-acero/60 fill-transparent"
        />
        <StatCard
          label="Total Prestados"
          value={totals.prestados}
          hint="Cilindros activos en poder de clientes"
          tone="text-brass"
          glyphTone="text-brass fill-brass/30"
        />
        <StatCard
          label="Gran Total de Envases"
          value={totals.total}
          hint="Patrimonio total de balones de la empresa"
          tone="text-tinta"
          glyphTone="text-acero fill-neblina"
        />
      </div>

      {/* Barra de proporción visual de stock */}
      <div className="rounded-[3px] border border-linea bg-papel p-4">
        <div className="flex items-center justify-between text-xs font-semibold text-acero mb-2">
          <span>Distribución física de envases</span>
          <span>{totals.total} unidades totales</span>
        </div>
        <div className="flex h-3 w-full overflow-hidden rounded-[2px] bg-neblina">
          <div
            style={{ width: `${totals.total ? (totals.llenos / totals.total) * 100 : 0}%` }}
            className="bg-lpg transition-all"
            title={`Llenos: ${totals.llenos}`}
          />
          <div
            style={{ width: `${totals.total ? (totals.vacios / totals.total) * 100 : 0}%` }}
            className="bg-acero transition-all"
            title={`Vacíos: ${totals.vacios}`}
          />
          <div
            style={{ width: `${totals.total ? (totals.prestados / totals.total) * 100 : 0}%` }}
            className="bg-brass transition-all"
            title={`Prestados: ${totals.prestados}`}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-lpg" />
            <span className="text-acero">Llenos ({number(totals.llenos)})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-acero" />
            <span className="text-acero">Vacíos ({number(totals.vacios)})</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-brass" />
            <span className="text-acero">Prestados ({number(totals.prestados)})</span>
          </div>
        </div>
      </div>

      {/* Filtros y Búsqueda */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-papel p-3 rounded-[3px] border border-linea">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero/70" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por marca, tipo de válvula o tamaño..."
            className="h-10 w-full rounded-[3px] border border-linea bg-white pl-9 pr-3 text-sm text-tinta placeholder:text-acero/60 focus:border-lpg focus:ring-1 focus:ring-lpg"
          />
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 text-xs text-acero font-medium">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Marca:</span>
          </div>
          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="h-10 rounded-[3px] border border-linea bg-white px-2.5 text-sm text-tinta focus:border-lpg"
          >
            <option value="todas">Todas</option>
            <option value="Solgas">Solgas</option>
            <option value="Masgas">Masgas</option>
          </select>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-10 rounded-[3px] border border-linea bg-white px-2.5 text-sm text-tinta focus:border-lpg"
          >
            <option value="todos">Válvula / Tipo</option>
            <option value="MG">MG (Normal)</option>
            <option value="SG">SG (Premium)</option>
            <option value="PG">PG (45 kg)</option>
          </select>
        </div>
      </div>

      {/* Tabla Desglosada por Producto */}
      <div className="rounded-[3px] border border-linea bg-papel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                <th className="py-3.5 px-4">Producto</th>
                <th className="py-3.5 px-3">Marca</th>
                <th className="py-3.5 px-3">Tipo</th>
                <th className="py-3.5 px-3">Tamaño</th>
                <th className="py-3.5 px-3 text-right">Precio Actual</th>
                <th className="py-3.5 px-3 text-right">Llenos</th>
                <th className="py-3.5 px-3 text-right">Vacíos</th>
                <th className="py-3.5 px-3 text-right">Prestados</th>
                <th className="py-3.5 px-3 text-right font-bold">Total</th>
                <th className="py-3.5 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              {filteredRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-acero">
                    No se encontraron productos que coincidan con la búsqueda.
                  </td>
                </tr>
              ) : (
                filteredRows.map(({ product, llenos, vacios, prestados, total }) => {
                  const isLowStock = llenos <= 10
                  return (
                    <tr key={product.id} className="hover:bg-neblina/30 transition-colors">
                      <td className="py-3.5 px-4 font-semibold text-tinta">
                        <div className="flex items-center gap-2">
                          <CylinderGlyph className="h-5 w-3 text-lpg shrink-0" />
                          <span>{product.nombre}</span>
                          {isLowStock && (
                            <Badge tone="amber" dot className="ml-1 text-[10px]">
                              Stock bajo
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-acero font-medium">{product.marca}</td>
                      <td className="py-3.5 px-3">
                        <Badge tone={product.tipo === 'PG' ? 'dark' : product.tipo === 'SG' ? 'blue' : 'neutral'}>
                          {product.tipo}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-3 text-acero">{product.tamano}</td>
                      <td className="py-3.5 px-3 text-right font-semibold text-tinta tabular-nums">
                        {money(product.precio)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-lpg-dark tabular-nums">
                        {number(llenos)}
                      </td>
                      <td className="py-3.5 px-3 text-right text-acero font-medium tabular-nums">
                        {number(vacios)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-semibold text-brass tabular-nums">
                        {number(prestados)}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold text-tinta tabular-nums">
                        {number(total)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedProductForPrice(product)
                            setPriceModalOpen(true)
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-lpg hover:text-lpg-dark hover:underline py-1 px-2 rounded-[2px]"
                          title="Actualizar precio de este producto"
                        >
                          <DollarSign className="h-3.5 w-3.5" />
                          Cambiar precio
                        </button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal para Registrar Movimiento de Almacén */}
      {movementModalOpen && (
        <ModalRegistrarMovimiento
          open={movementModalOpen}
          products={activeProducts}
          inventory={activeInventory}
          onClose={() => setMovementModalOpen(false)}
          onSave={handleSaveMovement}
        />
      )}

      {/* Modal para Actualizar Precios */}
      {priceModalOpen && (
        <ModalActualizarPrecio
          open={priceModalOpen}
          products={activeProducts}
          selectedProduct={selectedProductForPrice}
          priceHistory={priceHistory}
          onClose={() => setPriceModalOpen(false)}
          onSave={handleSavePrice}
        />
      )}
    </div>
  )
}

// ============================================================================
// MODAL: REGISTRAR MOVIMIENTO (INGRESO / SALIDA / AJUSTE)
// ============================================================================
function ModalRegistrarMovimiento({ open, products, inventory, onClose, onSave }) {
  const [tipo, setTipo] = useState('INGRESO')
  const [productoId, setProductoId] = useState(products[0]?.id || '')
  const [estadoBalon, setEstadoBalon] = useState('lleno')
  const [cantidad, setCantidad] = useState(1)
  const [motivo, setMotivo] = useState('')

  const currentStockRow = inventory.find((item) => item.productoId === productoId)
  const stockDisponible =
    estadoBalon === 'lleno' ? currentStockRow?.llenos ?? 0 : currentStockRow?.vacios ?? 0

  const isSalida = tipo === 'SALIDA'
  const isInvalid = cantidad <= 0 || (isSalida && cantidad > stockDisponible)

  function handleSubmit(e) {
    e.preventDefault()
    if (isInvalid) return
    onSave({
      tipo,
      productoId,
      estadoBalon,
      cantidad: Number(cantidad),
      motivo: motivo.trim() || `${tipo} de ${cantidad} balones ${estadoBalon}s`,
    })
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Registrar Movimiento de Inventario"
      description="Entrada, salida física o ajuste de balones en el patio de almacén."
      size="md"
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
        {/* Selector de Tipo de Movimiento */}
        <div>
          <label className="field-label">Tipo de Movimiento</label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'INGRESO', label: 'Ingreso', icon: ArrowDownLeft, color: 'text-lpg' },
              { id: 'SALIDA', label: 'Salida', icon: ArrowUpRight, color: 'text-flame' },
              { id: 'AJUSTE', label: 'Ajuste', icon: RefreshCw, color: 'text-brass' },
            ].map((item) => {
              const active = tipo === item.id
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTipo(item.id)}
                  className={`flex min-h-12 items-center justify-center gap-1.5 rounded-[3px] border text-xs font-semibold transition-all ${
                    active
                      ? 'border-lpg bg-lpg-soft text-lpg-dark ring-2 ring-lpg/20'
                      : 'border-linea bg-papel text-acero hover:border-acero/40'
                  }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-lpg' : item.color}`} />
                  {item.label}
                </button>
              )
            })}
          </div>
        </div>

        {/* Selección de Producto */}
        <div>
          <label className="field-label">Producto / Balón</label>
          <select
            value={productoId}
            onChange={(e) => setProductoId(e.target.value)}
            className="field-control"
          >
            {products.map((prod) => (
              <option key={prod.id} value={prod.id}>
                {prod.nombre} - {prod.marca} ({prod.tipo}) - S/ {prod.precio}
              </option>
            ))}
          </select>
        </div>

        {/* Estado del Balón (Lleno / Vacío) */}
        <div>
          <label className="field-label">Estado Físico del Balón</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setEstadoBalon('lleno')}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-[3px] border text-xs font-semibold ${
                estadoBalon === 'lleno'
                  ? 'border-lpg bg-lpg-soft text-lpg-dark ring-2 ring-lpg/20'
                  : 'border-linea bg-papel text-acero'
              }`}
            >
              <CylinderGlyph className="h-4 w-2.5 text-lpg fill-lpg" />
              Balón Lleno ({currentStockRow?.llenos ?? 0} disp.)
            </button>
            <button
              type="button"
              onClick={() => setEstadoBalon('vacio')}
              className={`flex min-h-11 items-center justify-center gap-2 rounded-[3px] border text-xs font-semibold ${
                estadoBalon === 'vacio'
                  ? 'border-lpg bg-lpg-soft text-lpg-dark ring-2 ring-lpg/20'
                  : 'border-linea bg-papel text-acero'
              }`}
            >
              <CylinderGlyph className="h-4 w-2.5 text-acero" />
              Balón Vacío ({currentStockRow?.vacios ?? 0} disp.)
            </button>
          </div>
        </div>

        {/* Cantidad con stepper */}
        <div>
          <label className="field-label">Cantidad</label>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setCantidad((c) => Math.max(1, Number(c) - 1))}
              className="h-11 w-11 shrink-0 rounded-[3px] border border-linea bg-papel text-lg font-bold hover:bg-neblina"
            >
              -
            </button>
            <input
              type="number"
              min="1"
              value={cantidad}
              onChange={(e) => setCantidad(Math.max(1, parseInt(e.target.value) || 1))}
              className="field-control text-center font-bold text-lg"
            />
            <button
              type="button"
              onClick={() => setCantidad((c) => Number(c) + 1)}
              className="h-11 w-11 shrink-0 rounded-[3px] border border-linea bg-papel text-lg font-bold hover:bg-neblina"
            >
              +
            </button>
          </div>
          {isSalida && cantidad > stockDisponible && (
            <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-flame">
              <TriangleAlert className="h-3.5 w-3.5" />
              Stock insuficiente: solo hay {stockDisponible} balones disponibles para salida.
            </p>
          )}
        </div>

        {/* Motivo */}
        <div>
          <label className="field-label">Motivo u Observación</label>
          <input
            type="text"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Descarga de camión de planta, Salida a ruta, Conteo físico..."
            className="field-control"
          />
        </div>

        {/* Botones de acción */}
        <div className="pt-2 flex justify-end gap-2 border-t border-linea">
          <button type="button" onClick={onClose} className="btn-secondary text-sm">
            Cancelar
          </button>
          <button type="submit" disabled={isInvalid} className="btn-primary text-sm">
            Guardar Movimiento
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ============================================================================
// MODAL: ACTUALIZAR PRECIOS E HISTORIAL
// ============================================================================
function ModalActualizarPrecio({ open, products, selectedProduct, priceHistory, onClose, onSave }) {
  const [productId, setProductId] = useState(selectedProduct?.id || products[0]?.id || '')
  const currentProd = products.find((p) => p.id === productId) || products[0]
  const [nuevoPrecio, setNuevoPrecio] = useState(currentProd?.precio?.toString() || '55')
  const [fechaInicio, setFechaInicio] = useState(isoDate(startOfToday()))
  const [showHistory, setShowHistory] = useState(false)

  const productHistory = priceHistory.filter((item) => item.productoId === productId)

  function handleSubmit(e) {
    e.preventDefault()
    const parsed = parseMoney(nuevoPrecio)
    if (parsed <= 0) return
    onSave(productId, parsed, fechaInicio)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Actualizar Precio de Producto"
      description="Cambia el precio de venta vigente y archiva el registro en el historial (RN-02)."
      size="md"
    >
      <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
        <div>
          <label className="field-label">Producto a Actualizar</label>
          <select
            value={productId}
            onChange={(e) => {
              setProductId(e.target.value)
              const selected = products.find((p) => p.id === e.target.value)
              if (selected) setNuevoPrecio(selected.precio.toString())
            }}
            className="field-control"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre} - {p.marca} ({p.tipo}) - Actual: S/ {p.precio}
              </option>
            ))}
          </select>
        </div>

        <div className="rounded-[3px] bg-neblina/50 p-3 border border-linea flex items-center justify-between">
          <div>
            <p className="text-xs text-acero font-medium">Precio Actual Vigente</p>
            <p className="text-xl font-bold text-tinta tabular-nums">{money(currentProd?.precio)}</p>
          </div>
          <button
            type="button"
            onClick={() => setShowHistory(!showHistory)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-lpg hover:underline"
          >
            <History className="h-3.5 w-3.5" />
            {showHistory ? 'Ocultar historial' : 'Ver historial'}
          </button>
        </div>

        {/* Vista expandible de histórico */}
        {showHistory && (
          <div className="rounded-[3px] border border-linea bg-papel p-3 text-xs">
            <p className="font-semibold text-tinta mb-2">Histórico de Precios de {currentProd.nombre}:</p>
            {productHistory.length === 0 ? (
              <p className="text-acero">No hay registros históricos previos.</p>
            ) : (
              <ul className="space-y-1.5">
                {productHistory.map((item) => (
                  <li key={item.id} className="flex justify-between border-b border-linea/40 pb-1">
                    <span className="font-semibold text-tinta">{money(item.precio)}</span>
                    <span className="text-acero">
                      Desde {shortDate(item.fechaInicio)} {item.fechaFin ? `hasta ${shortDate(item.fechaFin)}` : '(Vigente)'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div>
          <label className="field-label">Nuevo Precio de Venta (S/)</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-acero">S/</span>
            <input
              type="number"
              step="0.50"
              min="1"
              value={nuevoPrecio}
              onChange={(e) => setNuevoPrecio(e.target.value)}
              className="field-control pl-9 text-lg font-bold"
              required
            />
          </div>
          <p className="field-hint">
            El nuevo precio se aplicará a todas las ventas futuras. Las ventas y pedidos anteriores conservan su valor.
          </p>
        </div>

        <div>
          <label className="field-label">Fecha de Inicio de Vigencia</label>
          <input
            type="date"
            value={fechaInicio}
            onChange={(e) => setFechaInicio(e.target.value)}
            className="field-control"
          />
        </div>

        <div className="pt-2 flex justify-end gap-2 border-t border-linea">
          <button type="button" onClick={onClose} className="btn-secondary text-sm">
            Cancelar
          </button>
          <button type="submit" className="btn-primary text-sm">
            Guardar Nuevo Precio
          </button>
        </div>
      </form>
    </Modal>
  )
}
