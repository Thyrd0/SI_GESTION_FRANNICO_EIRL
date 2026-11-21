import { useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Modal } from './Modal'
import { money } from '../lib/format'

function emptyItem(productId = '') {
  return { productId, cantidad: '1' }
}

export function QuickOrderModal({ products, clients, submitting, onClose, onSave }) {
  const [clienteId, setClienteId] = useState('')
  const [direccion, setDireccion] = useState('')
  const [referencia, setReferencia] = useState('')
  const [items, setItems] = useState([emptyItem(products[0]?.id ?? '')])
  const [saving, setSaving] = useState(false)
  const enviandoRef = useRef(false)

  const activeProducts = products.filter((product) => product.activo !== false)
  const activeClients = clients.filter((client) => client.activo !== false)
  const detalles = items
    .filter((item) => item.productId && Number(item.cantidad) > 0)
    .map((item) => ({ producto: Number(item.productId), cantidad: Number(item.cantidad) }))
  const total = detalles.reduce((sum, item) => {
    const producto = activeProducts.find((entry) => entry.id === item.producto)
    return sum + (producto?.precio || 0) * item.cantidad
  }, 0)
  const canSave = Boolean(direccion.trim()) && detalles.length > 0 && !saving && !submitting

  function updateItem(index, field, value) {
    setItems((current) =>
      current.map((item, itemIndex) => (itemIndex === index ? { ...item, [field]: value } : item)),
    )
  }

  function handleClientChange(event) {
    const id = event.target.value
    setClienteId(id)
    if (!direccion.trim()) {
      const cliente = activeClients.find((entry) => entry.id === Number(id))
      if (cliente?.direccion) setDireccion(cliente.direccion)
    }
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (!canSave || enviandoRef.current) return
    enviandoRef.current = true
    setSaving(true)
    try {
      const data = await onSave({
        cliente: clienteId ? Number(clienteId) : null,
        direccion: direccion.trim(),
        referencia: referencia.trim() || null,
        detalles,
      })
      if (data) onClose()
    } finally {
      enviandoRef.current = false
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Pedido al paso"
      description="Queda asignado a tu ruta como pendiente. Luego usa Entregar para registrar el cobro."
      size="md"
    >
      <form onSubmit={handleSubmit}>
        <div className="space-y-4 p-4 sm:p-5">
          <div>
            <label htmlFor="quick-cliente" className="field-label">
              Cliente (opcional)
            </label>
            <select
              id="quick-cliente"
              value={clienteId}
              onChange={handleClientChange}
              className="field-control"
            >
              <option value="">Cliente ocasional (se identifica por dirección)</option>
              {activeClients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.nombre}
                  {client.documento ? ` · ${client.documento}` : ''}
                </option>
              ))}
            </select>
            <p className="field-hint">Si no eliges cliente, la venta registrará un casual con esta dirección.</p>
          </div>

          <div>
            <label htmlFor="quick-direccion" className="field-label">
              Dirección de entrega
            </label>
            <input
              id="quick-direccion"
              type="text"
              value={direccion}
              onChange={(event) => setDireccion(event.target.value)}
              placeholder="Ej. Jr. Tarapacá 210"
              className="field-control"
              autoComplete="off"
              required
            />
          </div>

          <div>
            <label htmlFor="quick-referencia" className="field-label">
              Referencia (opcional)
            </label>
            <input
              id="quick-referencia"
              type="text"
              value={referencia}
              onChange={(event) => setReferencia(event.target.value)}
              placeholder="Ej. frente al mercado"
              className="field-control"
              autoComplete="off"
            />
          </div>

          <fieldset>
            <legend className="field-label">Productos</legend>
            <div className="space-y-2">
              {items.map((item, index) => (
                <div key={index} className="flex gap-2">
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`quick-producto-${index}`} className="sr-only">
                      Producto {index + 1}
                    </label>
                    <select
                      id={`quick-producto-${index}`}
                      value={item.productId}
                      onChange={(event) => updateItem(index, 'productId', event.target.value)}
                      className="field-control"
                    >
                      <option value="">Selecciona un producto</option>
                      {activeProducts.map((product) => (
                        <option key={product.id} value={product.id}>
                          {product.nombre} · {money(product.precio)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="w-20 shrink-0">
                    <label htmlFor={`quick-cantidad-${index}`} className="sr-only">
                      Cantidad {index + 1}
                    </label>
                    <input
                      id={`quick-cantidad-${index}`}
                      type="number"
                      min="1"
                      inputMode="numeric"
                      value={item.cantidad}
                      onChange={(event) => updateItem(index, 'cantidad', event.target.value)}
                      className="field-control text-center tabular-nums"
                    />
                  </div>
                  {items.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => setItems((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                      className="grid h-12 w-12 shrink-0 place-items-center rounded-[3px] border border-linea bg-hueso text-acero hover:border-flame/30 hover:text-flame"
                      aria-label={`Quitar producto ${index + 1}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setItems((current) => [...current, emptyItem()])}
              className="btn-quiet mt-2 -ml-3 min-h-11 text-sm"
            >
              <Plus className="h-4 w-4" /> Agregar producto
            </button>
          </fieldset>

          <div className="flex items-center justify-between border-t border-linea pt-3">
            <span className="text-sm font-medium text-acero">Total estimado</span>
            <span className="font-display text-xl font-bold tabular-nums text-tinta">{money(total)}</span>
          </div>
        </div>

        <div className="sticky bottom-0 border-t border-linea bg-hueso/95 px-4 py-4 backdrop-blur sm:px-5">
          <button type="submit" disabled={!canSave} className="btn-primary h-14 w-full">
            {saving || submitting ? 'Guardando…' : 'Guardar en mi ruta'}
          </button>
          <p className="mt-2 text-center text-[11px] text-acero">
            El pedido aparecerá en “Por entregar” con el precio vigente de cada producto.
          </p>
        </div>
      </form>
    </Modal>
  )
}
