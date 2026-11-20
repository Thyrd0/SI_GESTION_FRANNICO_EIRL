import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, RotateCcw, Tag } from 'lucide-react'
import { Modal } from '../components/Modal'
import { apiMessage } from '../api/client'
import {
  bulkUpdatePrices,
  createProduct,
  listPriceHistory,
  listProducts,
  toggleProduct,
  updatePrice,
  updateProduct,
} from '../api/productos'
import { money, parseMoney } from '../lib/format'

const TIPOS = [
  { value: 'mg', label: 'MG - Válvula normal' },
  { value: 'sg', label: 'SG - Válvula premium' },
  { value: 'pg', label: 'PG - Balón industrial 45kg' },
]

const EMPTY_PRODUCT = { nombre: '', marca: '', tipo_balon: 'mg', tamano: '10 kg', precio_actual: '' }

export function Productos() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(EMPTY_PRODUCT)
  const [priceProduct, setPriceProduct] = useState(null)
  const [price, setPrice] = useState('')
  const [history, setHistory] = useState([])
  const [bulk, setBulk] = useState({ incremento: '', marca: '', tamano: '' })

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await listProducts()
      setProducts(Array.isArray(data) ? data : data.results ?? [])
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cargar el catálogo.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  function openCreate() {
    setEditing(null)
    setCreating(true)
    setForm(EMPTY_PRODUCT)
  }

  function openEdit(product) {
    setEditing(product)
    setForm({
      nombre: product.nombre,
      marca: product.marca,
      tipo_balon: product.tipo_balon,
      tamano: product.tamano,
      precio_actual: String(product.precio_actual),
    })
  }

  async function saveProduct(event) {
    event.preventDefault()
    setError('')
    const payload = {
      ...form,
      precio_actual: parseMoney(form.precio_actual),
    }
    try {
      if (editing) await updateProduct(editing.id, payload)
      else await createProduct(payload)
      setNotice(editing ? 'Producto actualizado.' : 'Producto creado.')
      setEditing(null)
      setCreating(false)
      await load()
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo guardar el producto.'))
    }
  }

  async function changeStatus(product) {
    setError('')
    try {
      await toggleProduct(product.id, !product.activo)
      setNotice(product.activo ? 'Producto desactivado.' : 'Producto activado.')
      await load()
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cambiar el estado.'))
    }
  }

  async function openPrice(product) {
    setError('')
    setPriceProduct(product)
    setPrice(String(product.precio_actual))
    setHistory([])
    try {
      const { data } = await listPriceHistory({ producto: product.id })
      setHistory(Array.isArray(data) ? data : data.results ?? [])
    } catch {
      setHistory([])
    }
  }

  async function savePrice(event) {
    event.preventDefault()
    if (!priceProduct) return
    setError('')
    try {
      await updatePrice(priceProduct.id, { nuevo_precio: parseMoney(price) })
      setNotice('Precio actualizado y archivado en el historial.')
      setPriceProduct(null)
      await load()
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo actualizar el precio.'))
    }
  }

  async function applyBulk(event) {
    event.preventDefault()
    setError('')
    const payload = {
      incremento: parseMoney(bulk.incremento),
      marca: bulk.marca.trim() || undefined,
      tamano: bulk.tamano.trim() || undefined,
    }
    try {
      const { data } = await bulkUpdatePrices(payload)
      setNotice(data.mensaje || 'Precios actualizados.')
      await load()
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo actualizar los precios.'))
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <header className="border-b border-linea pb-4">
        <p className="eyebrow">Módulo de productos / FranNico GLP</p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-tinta sm:text-3xl">Maestro de balones</h1>
        <p className="mt-1 text-sm text-acero">
          Marca, tamaño, tipo de válvula y precio vigente. El histórico conserva el precio de cada venta.
        </p>
      </header>

      {error ? <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">{error}</p> : null}
      {notice ? <p className="rounded-[3px] border border-pino/30 bg-pino-soft px-4 py-3 text-sm text-pino" role="status">{notice}</p> : null}

      <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
          <div>
            <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">Catálogo activo</h2>
            <p className="mt-0.5 text-xs text-acero">{products.length} producto(s)</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={openCreate} className="btn-secondary text-sm">
              <Plus className="h-4 w-4" /> Nuevo producto
            </button>
          </div>
        </div>

        <form onSubmit={applyBulk} className="grid gap-3 border-b border-linea bg-hueso px-4 py-4 sm:grid-cols-[1fr_1fr_1fr_auto] sm:px-5">
          <label className="block">
            <span className="field-label">Incremento S/</span>
            <input
              type="text"
              inputMode="decimal"
              required
              value={bulk.incremento}
              onChange={(event) => setBulk({ ...bulk, incremento: event.target.value })}
              className="field-control h-11"
              placeholder="1.00"
            />
          </label>
          <label className="block">
            <span className="field-label">Marca (opcional)</span>
            <input
              type="text"
              value={bulk.marca}
              onChange={(event) => setBulk({ ...bulk, marca: event.target.value })}
              className="field-control h-11"
              placeholder="Solgas"
            />
          </label>
          <label className="block">
            <span className="field-label">Tamaño (opcional)</span>
            <input
              type="text"
              value={bulk.tamano}
              onChange={(event) => setBulk({ ...bulk, tamano: event.target.value })}
              className="field-control h-11"
              placeholder="10 kg"
            />
          </label>
          <button type="submit" className="btn-primary h-11 self-end text-sm">
            <Tag className="h-4 w-4" /> Actualizar precios
          </button>
        </form>

        {loading ? (
          <p className="px-5 py-10 text-center text-sm text-acero">Cargando catálogo…</p>
        ) : products.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-acero">No hay productos registrados.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                <tr>
                  <th className="px-4 py-3 sm:px-5">Producto</th>
                  <th className="px-4 py-3">Marca / tipo</th>
                  <th className="px-4 py-3 text-right">Precio</th>
                  <th className="px-4 py-3 text-right">Stock</th>
                  <th className="px-4 py-3 text-right">Estado</th>
                  <th className="px-4 py-3 text-right sm:px-5">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {products.map((product) => (
                  <tr key={product.id} className={product.activo ? '' : 'opacity-60'}>
                    <td className="px-4 py-3 sm:px-5">
                      <p className="font-semibold text-tinta">{product.nombre}</p>
                      <p className="mt-0.5 text-xs text-acero">{product.tamano}</p>
                    </td>
                    <td className="px-4 py-3 text-acero">
                      {product.marca} <span className="text-xs">/ {product.tipo_balon.toUpperCase()}</span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-tinta">
                      {money(Number(product.precio_actual))}
                    </td>
                    <td className="px-4 py-3 text-right text-xs tabular-nums text-acero">
                      {product.stock_llenos} L / {product.stock_vacios} V / {product.stock_prestados} P
                    </td>
                    <td className="px-4 py-3 text-right text-xs font-semibold">
                      <span className={product.activo ? 'text-pino' : 'text-acero'}>
                        {product.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className="px-4 py-3 sm:px-5">
                      <div className="flex justify-end gap-1.5">
                        <button type="button" className="btn-quiet min-h-10 px-2 text-xs" onClick={() => openEdit(product)}>
                          <Pencil className="h-3.5 w-3.5" /> Editar
                        </button>
                        <button type="button" className="btn-quiet min-h-10 px-2 text-xs" onClick={() => openPrice(product)}>
                          <RotateCcw className="h-3.5 w-3.5" /> Precio
                        </button>
                        <button type="button" className="btn-quiet min-h-10 px-2 text-xs" onClick={() => changeStatus(product)}>
                          {product.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing !== null ? (
        <Modal open onClose={() => setEditing(null)} title="Editar producto" size="sm">
          <form onSubmit={saveProduct}>
            <div className="space-y-4 p-4 sm:p-5">
              <label className="block">
                <span className="field-label">Nombre comercial</span>
                <input
                  required
                  className="field-control"
                  value={form.nombre}
                  onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                />
              </label>
              <label className="block">
                <span className="field-label">Marca</span>
                <input
                  required
                  className="field-control"
                  value={form.marca}
                  onChange={(event) => setForm({ ...form, marca: event.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="field-label">Tipo</span>
                  <select
                    className="field-control"
                    value={form.tipo_balon}
                    onChange={(event) => setForm({ ...form, tipo_balon: event.target.value })}
                  >
                    {TIPOS.map((tipo) => (
                      <option key={tipo.value} value={tipo.value}>{tipo.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="field-label">Tamaño</span>
                  <input
                    required
                    className="field-control"
                    value={form.tamano}
                    onChange={(event) => setForm({ ...form, tamano: event.target.value })}
                  />
                </label>
              </div>
              <label className="block">
                <span className="field-label">Precio actual S/</span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  className="field-control"
                  value={form.precio_actual}
                  onChange={(event) => setForm({ ...form, precio_actual: event.target.value })}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-linea bg-hueso px-4 py-4 sm:px-5">
              <button type="button" className="btn-secondary" onClick={() => setEditing(null)}>Cancelar</button>
              <button type="submit" className="btn-primary">Guardar</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {creating ? (
        <Modal open onClose={() => setCreating(false)} title="Nuevo producto" size="sm">
          <form onSubmit={saveProduct}>
            <div className="space-y-4 p-4 sm:p-5">
              <label className="block">
                <span className="field-label">Nombre comercial</span>
                <input
                  required
                  autoFocus
                  className="field-control"
                  value={form.nombre}
                  onChange={(event) => setForm({ ...form, nombre: event.target.value })}
                />
              </label>
              <label className="block">
                <span className="field-label">Marca</span>
                <input
                  required
                  className="field-control"
                  value={form.marca}
                  onChange={(event) => setForm({ ...form, marca: event.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="field-label">Tipo</span>
                  <select
                    className="field-control"
                    value={form.tipo_balon}
                    onChange={(event) => setForm({ ...form, tipo_balon: event.target.value })}
                  >
                    {TIPOS.map((tipo) => (
                      <option key={tipo.value} value={tipo.value}>{tipo.label}</option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="field-label">Tamaño</span>
                  <input
                    required
                    className="field-control"
                    value={form.tamano}
                    onChange={(event) => setForm({ ...form, tamano: event.target.value })}
                  />
                </label>
              </div>
              <label className="block">
                <span className="field-label">Precio actual S/</span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  className="field-control"
                  value={form.precio_actual}
                  onChange={(event) => setForm({ ...form, precio_actual: event.target.value })}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-linea bg-hueso px-4 py-4 sm:px-5">
              <button type="button" className="btn-secondary" onClick={() => setCreating(false)}>Cancelar</button>
              <button type="submit" className="btn-primary">Crear</button>
            </div>
          </form>
        </Modal>
      ) : null}

      {priceProduct ? (
        <Modal open onClose={() => setPriceProduct(null)} title="Actualizar precio" size="sm">
          <form onSubmit={savePrice}>
            <div className="space-y-4 p-4 sm:p-5">
              <p className="text-sm text-acero">
                Producto: <span className="font-semibold text-tinta">{priceProduct.nombre}</span>
              </p>
              <label className="block">
                <span className="field-label">Nuevo precio S/</span>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  className="field-control"
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                />
              </label>
              <div>
                <p className="field-label">Historial</p>
                <div className="max-h-40 overflow-y-auto border border-linea">
                  {history.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-acero">Sin registros previos.</p>
                  ) : (
                    history.map((item) => (
                      <div key={item.id} className="flex justify-between border-b border-linea px-3 py-2 text-xs last:border-0">
                        <span className="text-acero">{item.fecha_inicio}</span>
                        <span className="font-semibold tabular-nums text-tinta">{money(Number(item.precio))}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-linea bg-hueso px-4 py-4 sm:px-5">
              <button type="button" className="btn-secondary" onClick={() => setPriceProduct(null)}>Cancelar</button>
              <button type="submit" className="btn-primary">Guardar precio</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
