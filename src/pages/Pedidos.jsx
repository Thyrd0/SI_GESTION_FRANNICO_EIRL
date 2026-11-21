import { useMemo, useState } from 'react'
import { Check, ClipboardList, Plus, Search, Trash2, UserPlus } from 'lucide-react'
import { Badge } from '../components/Badge'
import { shortDate } from '../lib/dates'
import { money } from '../lib/format'

const ESTADOS = {
  PENDIENTE: 'Por entregar',
  ENTREGADO: 'Entregado',
  NO_ENTREGADO: 'No entregado',
  pendiente: 'Por entregar',
  entregado: 'Entregado',
  'no-entregado': 'No entregado',
}

const TONOS = {
  PENDIENTE: 'amber',
  ENTREGADO: 'green',
  NO_ENTREGADO: 'red',
  pendiente: 'amber',
  entregado: 'green',
  'no-entregado': 'red',
}

function emptyItem(productId = '') {
  return { producto: productId, cantidad: 1 }
}

function emptyClient() {
  return { nombre: '', documento: '', telefono: '', direccion: '' }
}

export function Pedidos({
  orders,
  clients,
  products,
  zonas,
  repartidores,
  loading,
  submitting,
  onCreate,
  onAssign,
  onCreateClient,
  canAssign,
}) {
  const [cliente, setCliente] = useState('')
  const [zona, setZona] = useState('')
  const [direccion, setDireccion] = useState('')
  const [referencia, setReferencia] = useState('')
  const [repartidor, setRepartidor] = useState('')
  const [items, setItems] = useState([emptyItem()])
  const [showClientForm, setShowClientForm] = useState(false)
  const [newClient, setNewClient] = useState(emptyClient())
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('TODOS')

  const activeProducts = products.filter((product) => product.activo !== false)
  const filteredOrders = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return orders.filter((order) => {
      const matchesSearch =
        !needle ||
        order.cliente.toLowerCase().includes(needle) ||
        order.direccion.toLowerCase().includes(needle) ||
        String(order.id).includes(needle)
      const matchesStatus =
        statusFilter === 'TODOS' ||
        (statusFilter === 'PENDIENTE' && order.estado === 'pendiente') ||
        (statusFilter === 'ENTREGADO' && order.estado === 'entregado') ||
        (statusFilter === 'NO_ENTREGADO' && order.estado === 'no-entregado')
      return matchesSearch && matchesStatus
    })
  }, [orders, search, statusFilter])

  function updateItem(index, field, value) {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, [field]: value } : item)),
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const detalles = items
      .filter((item) => item.producto && Number(item.cantidad) > 0)
      .map((item) => ({ producto: Number(item.producto), cantidad: Number(item.cantidad) }))
    if (!direccion.trim() || detalles.length === 0) return

    const data = await onCreate({
      cliente: cliente ? Number(cliente) : null,
      zona: zona ? Number(zona) : null,
      direccion: direccion.trim(),
      referencia: referencia.trim() || null,
      repartidor: repartidor ? Number(repartidor) : null,
      detalles,
    })
    if (!data) return

    setCliente('')
    setZona('')
    setDireccion('')
    setReferencia('')
    setItems([emptyItem(activeProducts[0]?.id ?? '')])
  }

  async function handleCreateClient(event) {
    event.preventDefault()
    const nombre = newClient.nombre.trim()
    const documento = newClient.documento.trim()
    const telefono = newClient.telefono.trim()
    const direccionNueva = newClient.direccion.trim()
    if (!nombre || (!documento && !telefono && !direccionNueva)) return

    const data = await onCreateClient({
      nombre,
      tipo: documento || telefono ? 'IDENTIFICADO' : 'CASUAL',
      documento: documento || null,
      telefono: telefono || null,
      direccion_referencia: direccionNueva || null,
    })
    if (!data) return

    setCliente(data.id)
    if (!direccion) setDireccion(data.direccion_referencia || '')
    setNewClient(emptyClient())
    setShowClientForm(false)
  }

  return (
    <div className="space-y-6 pb-12">
      <header className="border-b border-linea pb-4">
        <span className="eyebrow">Reparto / FranNico GLP</span>
        <h1 className="font-display text-2xl font-bold tracking-tight text-tinta sm:text-3xl">
          Pedidos y asignación
        </h1>
        <p className="mt-1 text-sm leading-relaxed text-acero">
          Recepciona pedidos por llamada o WhatsApp, elige la zona y asígnalos al repartidor de hoy.
        </p>
      </header>

      <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
        <div className="border-b border-linea px-4 py-3 sm:px-5">
          <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">Nuevo pedido</h2>
          <p className="mt-0.5 text-xs text-acero">La dirección puede ser una zona del catálogo o texto libre (Q8).</p>
        </div>

        <form onSubmit={handleSubmit} className="grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <label className="block sm:col-span-2">
            <span className="field-label">Cliente</span>
            <div className="flex gap-2">
              <select
                value={cliente}
                onChange={(event) => setCliente(event.target.value)}
                className="field-control h-11"
              >
                <option value="">Cliente ocasional (sin registrar)</option>
                {clients.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nombre}
                    {item.documento ? ` · ${item.documento}` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowClientForm((current) => !current)}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-[3px] border border-linea text-acero hover:border-lpg hover:text-lpg"
                aria-label="Registrar cliente nuevo"
                title="Registrar cliente nuevo"
              >
                <UserPlus className="h-4 w-4" />
              </button>
            </div>
          </label>

          {showClientForm ? (
            <div className="space-y-2 rounded-[3px] border border-linea bg-neblina/30 p-3 sm:col-span-2">
              <p className="text-xs font-bold uppercase tracking-wider text-acero">Cliente nuevo</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Nombre o razón social *"
                  value={newClient.nombre}
                  onChange={(event) => setNewClient({ ...newClient, nombre: event.target.value })}
                  className="field-control !h-11 text-sm"
                  required
                />
                <input
                  type="text"
                  placeholder="DNI / RUC"
                  value={newClient.documento}
                  onChange={(event) => setNewClient({ ...newClient, documento: event.target.value })}
                  className="field-control !h-11 text-sm"
                />
                <input
                  type="tel"
                  placeholder="Teléfono"
                  value={newClient.telefono}
                  onChange={(event) => setNewClient({ ...newClient, telefono: event.target.value })}
                  className="field-control !h-11 text-sm"
                />
                <input
                  type="text"
                  placeholder="Dirección / referencia"
                  value={newClient.direccion}
                  onChange={(event) => setNewClient({ ...newClient, direccion: event.target.value })}
                  className="field-control !h-11 text-sm"
                />
              </div>
              <button type="button" onClick={handleCreateClient} className="btn-secondary text-sm">
                <Check className="h-4 w-4" /> Guardar cliente
              </button>
            </div>
          ) : null}

          <label className="block">
            <span className="field-label">Zona del catálogo (opcional)</span>
            <select
              value={zona}
              onChange={(event) => {
                const selected = zonas.find((item) => String(item.id) === event.target.value)
                setZona(event.target.value)
                if (selected?.direccion_referencia && !direccion) {
                  setDireccion(selected.direccion_referencia)
                }
              }}
              className="field-control h-11"
            >
              <option value="">Sin zona</option>
              {zonas.map((item) => (
                <option key={item.id} value={item.id}>{item.nombre}</option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="field-label">Dirección de entrega *</span>
            <input
              type="text"
              required
              value={direccion}
              onChange={(event) => setDireccion(event.target.value)}
              placeholder="Ej. Av. 28 de Julio 412"
              className="field-control h-11"
            />
          </label>

          <label className="block">
            <span className="field-label">Referencia</span>
            <input
              type="text"
              value={referencia}
              onChange={(event) => setReferencia(event.target.value)}
              placeholder="Ej. casa azul, frente al mercado"
              className="field-control h-11"
            />
          </label>

          <label className="block">
            <span className="field-label">Repartidor asignado (opcional)</span>
            <select
              value={repartidor}
              onChange={(event) => setRepartidor(event.target.value)}
              className="field-control h-11"
            >
              <option value="">Asignar después</option>
              {repartidores.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre_completo || item.username}
                </option>
              ))}
            </select>
          </label>

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <span className="field-label">Productos del pedido</span>
              <button
                type="button"
                onClick={() => setItems((current) => [...current, emptyItem(activeProducts[0]?.id ?? '')])}
                className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-lpg hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Agregar producto
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {items.map((item, index) => (
                <div key={index} className="grid grid-cols-[1fr_90px_44px] gap-2">
                  <select
                    value={item.producto}
                    onChange={(event) => updateItem(index, 'producto', event.target.value)}
                    className="field-control h-11"
                    aria-label={`Producto ${index + 1}`}
                  >
                    <option value="">Seleccionar…</option>
                    {activeProducts.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.nombre} · {money(product.precio)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="1"
                    value={item.cantidad}
                    onChange={(event) => updateItem(index, 'cantidad', event.target.value)}
                    className="field-control h-11 text-right tabular-nums"
                    aria-label={`Cantidad ${index + 1}`}
                  />
                  <button
                    type="button"
                    disabled={items.length === 1}
                    onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                    className="grid h-11 w-11 place-items-center rounded-[3px] border border-linea text-acero hover:text-flame disabled:opacity-40"
                    aria-label={`Quitar producto ${index + 1}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="sm:col-span-2 flex justify-end border-t border-linea pt-4">
            <button
              type="submit"
              disabled={submitting || activeProducts.length === 0}
              className="btn-primary text-sm disabled:opacity-50"
            >
              <ClipboardList className="h-4 w-4" />
              {submitting ? 'Registrando…' : 'Registrar pedido'}
            </button>
          </div>
        </form>
      </section>

      <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
        <div className="flex flex-col gap-3 border-b border-linea p-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
          <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">
            Pedidos registrados
          </h2>
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar pedido"
                aria-label="Buscar pedido"
                className="h-10 w-full rounded-[3px] border border-linea bg-white pl-9 pr-3 text-sm sm:w-56"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="h-10 rounded-[3px] border border-linea bg-white px-2 text-sm"
              aria-label="Filtrar por estado"
            >
              <option value="TODOS">Todos</option>
              <option value="PENDIENTE">Por entregar</option>
              <option value="ENTREGADO">Entregados</option>
              <option value="NO_ENTREGADO">No entregados</option>
            </select>
          </div>
        </div>

        {loading ? (
          <p className="px-5 py-10 text-center text-sm text-acero">Cargando pedidos…</p>
        ) : filteredOrders.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-acero">No hay pedidos que coincidan con los filtros.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                <tr>
                  <th className="px-4 py-3">Pedido</th>
                  <th className="px-3 py-3">Cliente</th>
                  <th className="px-3 py-3">Dirección</th>
                  <th className="px-3 py-3">Productos</th>
                  <th className="px-3 py-3 text-right">Total</th>
                  <th className="px-3 py-3">Estado</th>
                  <th className="px-4 py-3">Repartidor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {filteredOrders.map((order) => (
                  <tr key={order.id} className="hover:bg-neblina/30">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-tinta">#{order.id}</p>
                      <p className="text-xs text-acero">{shortDate(order.fecha)}</p>
                    </td>
                    <td className="px-3 py-3 text-tinta">{order.cliente}</td>
                    <td className="px-3 py-3">
                      <p className="text-tinta">{order.direccion}</p>
                      {order.referencia ? <p className="text-xs text-acero">{order.referencia}</p> : null}
                      {order.zona ? <p className="text-xs text-acero">{order.zona}</p> : null}
                    </td>
                    <td className="px-3 py-3 text-acero">
                      {order.detalles.map((detalle) => (
                        <p key={detalle.id}>
                          {detalle.cantidad} × {detalle.producto_nombre}
                        </p>
                      ))}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold tabular-nums text-tinta">
                      {money(order.total)}
                    </td>
                    <td className="px-3 py-3">
                      <Badge tone={TONOS[order.estado] || 'neutral'} dot>
                        {ESTADOS[order.estado] || order.estado}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {canAssign ? (
                        <select
                          value={order.repartidorId || ''}
                          onChange={(event) => onAssign(order.id, event.target.value)}
                          disabled={submitting}
                          className="h-10 w-full rounded-[3px] border border-linea bg-white px-2 text-xs"
                          aria-label={`Repartidor del pedido ${order.id}`}
                        >
                          <option value="">Sin asignar</option>
                          {repartidores.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.nombre_completo || item.username}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-acero">{order.repartidor}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
