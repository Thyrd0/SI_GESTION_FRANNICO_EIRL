import { useMemo, useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronDown, Minus, Plus, TriangleAlert } from 'lucide-react'
import { Modal } from './Modal'
import { PRODUCTS } from '../data/mock'

const QUICK_QUANTITIES = [1, 5, 10, 24]

export function MovementModal({ inventory, onClose, onSave }) {
  const [tipo, setTipo] = useState('INGRESO')
  const [productId, setProductId] = useState(PRODUCTS[0].id)
  const [estadoBalon, setEstadoBalon] = useState('lleno')
  const [cantidad, setCantidad] = useState(1)
  const [motivo, setMotivo] = useState('')

  const row = inventory.find((item) => item.productoId === productId)
  const current = estadoBalon === 'lleno' ? row?.llenos ?? 0 : row?.vacios ?? 0
  const isExit = tipo === 'SALIDA'
  const resulting = isExit ? current - cantidad : current + cantidad
  const invalid = cantidad < 1 || (isExit && cantidad > current)
  const product = PRODUCTS.find((item) => item.id === productId)

  const stateLabel = estadoBalon === 'lleno' ? 'llenos' : 'vacíos'
  const summary = useMemo(() => {
    if (isExit && cantidad > current) {
      return `Solo hay ${current} ${stateLabel}. Baja la cantidad para continuar.`
    }
    return `Quedarán ${Math.max(resulting, 0)} ${stateLabel}`
  }, [current, stateLabel, isExit, cantidad, resulting])

  function submit(event) {
    event.preventDefault()
    if (invalid) return
    onSave({ tipo, productoId: productId, estadoBalon, cantidad: Number(cantidad), motivo: motivo.trim() })
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Registrar movimiento"
      description="Entrada o salida de balones del almacén."
      size="md"
    >
      <form onSubmit={submit}>
        <div className="space-y-5 p-4 sm:p-5">
          <div>
            <p className="field-label">Tipo de movimiento</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setTipo('INGRESO')}
                aria-pressed={tipo === 'INGRESO'}
                className={`flex min-h-14 items-center justify-center gap-2 rounded-[3px] border text-sm font-semibold transition-colors ${
                  tipo === 'INGRESO'
                    ? 'border-lpg bg-lpg-soft text-lpg-dark ring-2 ring-lpg/15'
                    : 'border-linea bg-papel text-acero hover:border-acero/40'
                }`}
              >
                <ArrowDownLeft className="h-4 w-4" />
                Ingreso
              </button>
              <button
                type="button"
                onClick={() => setTipo('SALIDA')}
                aria-pressed={tipo === 'SALIDA'}
                className={`flex min-h-14 items-center justify-center gap-2 rounded-[3px] border text-sm font-semibold transition-colors ${
                  tipo === 'SALIDA'
                    ? 'border-flame bg-flame/5 text-flame ring-2 ring-flame/10'
                    : 'border-linea bg-papel text-acero hover:border-acero/40'
                }`}
              >
                <ArrowUpRight className="h-4 w-4" />
                Salida
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="mov-producto" className="field-label">
              Producto
            </label>
            <div className="relative">
              <select
                id="mov-producto"
                value={productId}
                onChange={(event) => setProductId(event.target.value)}
                className="field-control appearance-none pr-10"
              >
                {PRODUCTS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.nombre} ({item.tipo}), {item.marca}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
            </div>
          </div>

          <div>
            <p className="field-label">Estado del balón</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'lleno', label: 'Lleno', count: row?.llenos ?? 0 },
                { id: 'vacio', label: 'Vacío', count: row?.vacios ?? 0 },
              ].map((option) => {
                const active = estadoBalon === option.id
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setEstadoBalon(option.id)}
                    aria-pressed={active}
                    className={`flex min-h-14 items-center justify-between gap-2 rounded-[3px] border px-3 text-left transition-colors ${
                      active
                        ? 'border-tinta bg-neblina text-tinta'
                        : 'border-linea bg-papel text-acero hover:border-acero/40'
                    }`}
                  >
                    <span className="text-sm font-semibold">{option.label}</span>
                    <span className="text-xs tabular-nums text-acero">{option.count}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div>
            <label htmlFor="mov-cantidad" className="field-label">
              Cantidad
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCantidad((value) => Math.max(1, value - 1))}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-[3px] border border-linea bg-papel text-tinta hover:border-acero/50"
                aria-label="Restar uno"
              >
                <Minus className="h-5 w-5" />
              </button>
              <input
                id="mov-cantidad"
                type="number"
                min="1"
                inputMode="numeric"
                value={cantidad}
                onChange={(event) => setCantidad(Math.max(1, Number(event.target.value) || 1))}
                className="h-12 w-full rounded-[3px] border border-linea bg-papel px-3 text-center font-display text-xl font-bold tabular-nums text-tinta focus:border-lpg focus:ring-2 focus:ring-lpg/20"
              />
              <button
                type="button"
                onClick={() => setCantidad((value) => value + 1)}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-[3px] border border-linea bg-papel text-tinta hover:border-acero/50"
                aria-label="Sumar uno"
              >
                <Plus className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {QUICK_QUANTITIES.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setCantidad(value)}
                  className={`min-h-11 rounded-[3px] border px-3 text-xs font-semibold transition-colors ${
                    cantidad === value
                      ? 'border-tinta bg-tinta text-hueso'
                      : 'border-linea bg-papel text-acero hover:border-acero/40 hover:text-tinta'
                  }`}
                >
                  {value}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="mov-motivo" className="field-label">
              Motivo <span className="font-normal text-acero">(opcional)</span>
            </label>
            <input
              id="mov-motivo"
              type="text"
              value={motivo}
              onChange={(event) => setMotivo(event.target.value)}
              placeholder="Ej. descarga de camión"
              className="field-control"
            />
          </div>

          <div
            className={`rounded-[3px] border px-4 py-3 ${
              invalid ? 'border-flame/25 bg-flame/5 text-flame' : 'border-linea bg-papel text-tinta'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-semibold">
              {invalid ? <TriangleAlert className="h-4 w-4" /> : null}
              {product?.nombre} ({product?.tipo})
            </div>
            <p className={`mt-1.5 font-display text-xl font-bold tabular-nums ${invalid ? 'text-flame' : 'text-tinta'}`}>
              {summary}
            </p>
          </div>
        </div>

        <div className="sticky bottom-0 border-t border-linea bg-hueso/95 px-4 py-4 backdrop-blur sm:px-5">
          <button type="submit" disabled={invalid} className="btn-primary h-14 w-full text-base">
            Registrar movimiento
          </button>
        </div>
      </form>
    </Modal>
  )
}
