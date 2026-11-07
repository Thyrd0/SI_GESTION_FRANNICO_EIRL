import { useMemo, useState } from 'react'
import {
  ArrowLeftRight,
  CalendarDays,
  Check,
  ChevronDown,
  MapPin,
  Minus,
  Phone,
  Plus,
  RotateCcw,
  Search,
  UserRound,
  X,
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { CLIENTS, PRODUCTS } from '../data/mock'
import { dueInfo, isoDate, longDate, shortDate, startOfToday } from '../lib/dates'
import { money } from '../lib/format'

const QUICK_PRODUCTS = ['solgas-mg-10', 'masgas-mg-10', 'solgas-pg-45', 'masgas-pg-45']
const DUE_TONE = { danger: 'red', warning: 'amber', neutral: 'neutral' }

function LoansPanel({ loans, onReturnLoan }) {
  return (
    <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
      <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-4">
        <div>
          <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">Préstamos abiertos</h2>
          <p className="mt-0.5 text-xs text-acero">Balones fuera sin vacío devuelto.</p>
        </div>
        <Badge tone={loans.length ? 'amber' : 'green'}>{loans.length}</Badge>
      </div>

      {loans.length === 0 ? (
        <div className="px-5 py-10 text-center">
          <Check className="mx-auto h-7 w-7 text-pino" />
          <p className="mt-2 text-sm font-semibold text-tinta">Sin préstamos abiertos</p>
          <p className="mt-1 text-xs leading-relaxed text-acero">Todos los balones prestados ya volvieron al almacén.</p>
        </div>
      ) : (
        <div className="divide-y divide-linea">
          {loans.map((loan) => {
            const product = PRODUCTS.find((item) => item.id === loan.productoId)
            const due = dueInfo(loan.compromiso, loan.fechaPrestamo)
            return (
              <article key={loan.id} className="px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold leading-tight text-tinta">{loan.cliente}</h3>
                    <p className="mt-1 text-xs leading-snug text-acero">
                      {product?.nombre} × {loan.cantidad}
                    </p>
                  </div>
                  <Badge tone={DUE_TONE[due.tone]} dot className="shrink-0">
                    {due.label}
                  </Badge>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 border-t border-linea/70 pt-2.5">
                  <p className="text-[11px] text-acero">
                    Prestado el {shortDate(loan.fechaPrestamo)}
                    {due.automatic ? ' (plazo de 7 días)' : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => onReturnLoan(loan.id)}
                    className="btn-quiet min-h-11 shrink-0 px-2 text-xs text-lpg hover:bg-lpg-soft"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Devolver
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
      <p className="border-t border-linea bg-hueso px-4 py-3 text-[11px] leading-relaxed text-acero">
        Al devolver, los balones pasan a vacíos. Si no hay fecha de compromiso, el sistema alerta a los 7 días.
      </p>
    </section>
  )
}

export function RegisterLoan({
  loans,
  onSaveLoan,
  onReturnLoan,
  initialClientId,
  initialProductId,
  initialQuantity = 1,
  initialEntregaId = null,
  initialFromDelivery = false,
}) {
  const initialClient = CLIENTS.find((client) => client.id === initialClientId) || null
  const [query, setQuery] = useState(initialClient?.nombre || '')
  const [selectedClient, setSelectedClient] = useState(initialClient)
  const [productId, setProductId] = useState(initialProductId || '')
  const [commitment, setCommitment] = useState('')
  const [error, setError] = useState('')
  const [fromDelivery, setFromDelivery] = useState(initialFromDelivery)
  const [quantity, setQuantity] = useState(initialFromDelivery ? initialQuantity : 1)

  const today = isoDate(startOfToday())
  const due = dueInfo(commitment, today)
  const canSave = Boolean(selectedClient && productId && (!commitment || commitment >= today))
  const pastCommitment = Boolean(commitment && commitment < today)

  const normalizedQuery = query.trim().toLowerCase()
  const suggestions = useMemo(() => {
    if (!normalizedQuery) return []
    if (selectedClient && selectedClient.nombre === query) return []
    return CLIENTS.filter(
      (client) =>
        client.nombre.toLowerCase().includes(normalizedQuery) || client.documento.includes(normalizedQuery),
    ).slice(0, 5)
  }, [normalizedQuery, query, selectedClient])

  const showNewClient =
    normalizedQuery.length > 2 &&
    !selectedClient &&
    suggestions.length === 0

  function updateQuery(event) {
    const value = event.target.value
    setQuery(value)
    setError('')
    if (selectedClient && value !== selectedClient.nombre) setSelectedClient(null)
  }

  function pickClient(client) {
    setSelectedClient(client)
    setQuery(client.nombre)
    setError('')
  }

  function useNewClient() {
    const name = query.trim()
    setSelectedClient({ id: null, nombre: name, documento: '', direccion: '', telefono: '' })
    setQuery(name)
    setError('')
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!selectedClient) {
      setError('Elige un cliente de la lista o usa el nombre escrito como cliente nuevo.')
      return
    }
    if (!productId) {
      setError('Elige el producto que se lleva el cliente.')
      return
    }
    if (pastCommitment) {
      setError('La fecha de devolución no puede quedar en el pasado.')
      return
    }
    onSaveLoan({
      clienteId: selectedClient.id,
      cliente: selectedClient.nombre,
      productoId: productId,
      cantidad: quantity,
      compromiso: commitment,
      fechaPrestamo: today,
      repartidor: 'Luis Chávez',
      origen: fromDelivery ? 'entrega-sin-vacio' : 'manual',
      entregaId: fromDelivery ? initialEntregaId : null,
    })
    setSelectedClient(null)
    setQuery('')
    setProductId('')
    setCommitment('')
    setError('')
    setFromDelivery(false)
    setQuantity(1)
  }

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_368px] xl:items-start xl:gap-10">
      <div className="min-w-0">
        <header className="border-b border-linea pb-6">
          <p className="text-sm font-medium text-acero">{longDate(startOfToday())}</p>
          <h1 className="mt-1 font-display text-[38px] font-bold leading-[0.95] tracking-[-0.045em] text-tinta sm:text-5xl">
            Registrar préstamo
          </h1>
          <p className="mt-3 max-w-[54ch] text-sm leading-relaxed text-acero">
            {fromDelivery
              ? 'Confirma el préstamo de los balones que quedaron sin vacío en la entrega. Va aparte de la venta.'
              : 'El cliente se lleva un balón lleno sin dejar el vacío. Va aparte de la venta, incluso si la venta queda fiada.'}
          </p>
        </header>

        <form onSubmit={handleSubmit} className="mt-6">
          {fromDelivery ? (
            <div className="mb-3 flex gap-3 rounded-[3px] border border-brass/30 bg-brass-soft px-3.5 py-3 text-brass">
              <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="text-xs leading-relaxed">
                {quantity === 1
                  ? 'Este balón ya salió del stock en la entrega.'
                  : `Estos ${quantity} balones ya salieron del stock en la entrega.`}{' '}
                Al guardar, solo se suman a prestados.
              </p>
            </div>
          ) : null}
          <div className="overflow-hidden rounded-[3px] border border-linea bg-papel">
            <div className="border-b border-linea px-4 py-4 sm:px-5">
              <label htmlFor="cliente" className="field-label">
                Cliente
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
                <input
                  id="cliente"
                  type="text"
                  value={query}
                  onChange={updateQuery}
                  placeholder="Buscar por nombre o DNI"
                  autoComplete="off"
                  className="field-control h-[52px] pl-10 pr-10 text-base"
                  aria-autocomplete="list"
                  aria-describedby="cliente-hint"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('')
                      setSelectedClient(null)
                    }}
                    className="absolute right-1 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-[2px] text-acero hover:bg-neblina hover:text-tinta"
                    aria-label="Limpiar cliente"
                  >
                    <X className="h-4 w-4" />
                  </button>
                ) : null}
              </div>
              <p id="cliente-hint" className="field-hint">
                Escribe al menos dos letras para ver coincidencias.
              </p>

              {suggestions.length > 0 ? (
                <div className="mt-2 divide-y divide-linea overflow-hidden rounded-[3px] border border-linea bg-hueso">
                  {suggestions.map((client) => (
                    <button
                      key={client.id}
                      type="button"
                      onClick={() => pickClient(client)}
                      className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left transition-colors hover:bg-neblina/70"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-tinta">{client.nombre}</span>
                        <span className="mt-0.5 block truncate text-xs text-acero">{client.direccion}</span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-acero">{client.documento}</span>
                    </button>
                  ))}
                </div>
              ) : null}

              {showNewClient ? (
                <div className="mt-2 rounded-[3px] border border-linea bg-hueso px-3 py-3">
                  <p className="text-xs text-acero">No encontramos ese nombre en la lista.</p>
                  <button
                    type="button"
                    onClick={useNewClient}
                    className="mt-2 inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-lpg hover:underline"
                  >
                    <UserRound className="h-4 w-4" />
                    Usar "{query.trim()}" como cliente nuevo
                  </button>
                </div>
              ) : null}

              {selectedClient ? (
                <div className="mt-3 flex flex-wrap items-start gap-x-4 gap-y-1.5 rounded-[3px] bg-lpg-soft/70 px-3 py-2.5 text-xs text-lpg-dark">
                  {selectedClient.id ? (
                    <>
                      <span className="inline-flex items-center gap-1.5">
                        <UserRound className="h-3.5 w-3.5" /> DNI {selectedClient.documento}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5" /> {selectedClient.telefono}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5" /> {selectedClient.direccion}
                      </span>
                    </>
                  ) : (
                    <span className="font-semibold">Cliente nuevo. Se guardará con el nombre escrito.</span>
                  )}
                </div>
              ) : null}
            </div>

            <div className="border-b border-linea px-4 py-4 sm:px-5">
              <label htmlFor="producto-prestamo" className="field-label">
                Producto que se lleva
              </label>
              <div className="mb-2 flex gap-2 overflow-x-auto pb-1">
                {QUICK_PRODUCTS.map((id) => {
                  const product = PRODUCTS.find((item) => item.id === id)
                  const active = productId === id
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setProductId(id)
                        setError('')
                      }}
                      aria-pressed={active}
                      className={`min-h-11 shrink-0 rounded-[3px] border px-3 text-left text-xs font-semibold transition-colors ${
                        active
                          ? 'border-lpg bg-lpg text-white'
                          : 'border-linea bg-hueso text-acero hover:border-acero/40 hover:text-tinta'
                      }`}
                    >
                      {product?.nombre}
                      <span className={`ml-1.5 text-[10px] font-normal ${active ? 'text-white/80' : 'text-acero'}`}>
                        {product?.tipo}
                      </span>
                    </button>
                  )
                })}
              </div>
              <div className="relative">
                <select
                  id="producto-prestamo"
                  value={productId}
                  onChange={(event) => {
                    setProductId(event.target.value)
                    setError('')
                  }}
                  className="field-control appearance-none pr-10"
                >
                  <option value="">Elige un producto</option>
                  {PRODUCTS.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.nombre} ({product.tipo}), {money(product.precio)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
              </div>

              <div className="mt-4 flex items-center justify-between gap-4 rounded-[3px] border border-linea bg-hueso px-3 py-2.5">
                <div>
                  <p className="text-sm font-semibold text-tinta">Cantidad</p>
                  <p className="mt-0.5 text-xs text-acero">Balones que se lleva el cliente</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setQuantity((current) => Math.max(1, current - 1))
                      setError('')
                    }}
                    disabled={quantity <= 1}
                    aria-label="Quitar un balón"
                    className="grid h-11 w-11 place-items-center rounded-[3px] border border-linea bg-papel text-tinta transition-colors hover:border-acero/40 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span
                    className="w-10 text-center font-display text-xl font-bold tabular-nums text-tinta"
                    aria-live="polite"
                    aria-label={`${quantity} ${quantity === 1 ? 'balón' : 'balones'}`}
                  >
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuantity((current) => Math.min(10, current + 1))
                      setError('')
                    }}
                    disabled={quantity >= 10}
                    aria-label="Agregar un balón"
                    className="grid h-11 w-11 place-items-center rounded-[3px] border border-linea bg-papel text-tinta transition-colors hover:border-acero/40 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-3 flex items-center gap-1.5 text-[11px] text-acero">
                <UserRound className="h-3.5 w-3.5" />
                Registrado por <span className="font-semibold text-tinta">Luis Chávez</span>, repartidor.
              </p>
            </div>

            <div className="px-4 py-4 sm:px-5">
              <label htmlFor="compromiso" className="field-label">
                Fecha de compromiso de devolución
                <span className="ml-1 font-normal text-acero">(opcional)</span>
              </label>
              <input
                id="compromiso"
                type="date"
                min={today}
                value={commitment}
                onChange={(event) => {
                  setCommitment(event.target.value)
                  setError('')
                }}
                className="field-control"
              />
              <p className="field-hint">Si lo dejas en blanco, el plazo es de 7 días.</p>
              {pastCommitment ? (
                <p className="mt-2 text-xs font-medium text-flame">Elige hoy o una fecha futura.</p>
              ) : null}

              <div className="mt-4 rounded-[3px] border border-linea bg-hueso px-4 py-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-acero">
                  <CalendarDays className="h-4 w-4 text-lpg" />
                  Compromiso de devolución
                </div>
                <p className="mt-1.5 font-display text-2xl font-bold tracking-[-0.02em] text-tinta">
                  {longDate(due.target)}
                </p>
                <p className="mt-1 text-xs text-acero">
                  {commitment ? 'Fecha elegida para la devolución.' : 'Plazo automático de 7 días.'}
                </p>
              </div>
            </div>
          </div>

          {error ? (
            <p role="alert" className="mt-3 rounded-[3px] border border-flame/25 bg-flame/5 px-3 py-2.5 text-sm text-flame">
              {error}
            </p>
          ) : null}

          <button type="submit" disabled={!canSave} className="btn-primary mt-4 h-14 w-full text-base">
            <ArrowLeftRight className="h-5 w-5" />
            Guardar préstamo
          </button>
          <p className="mt-2 text-center text-[11px] leading-relaxed text-acero">
            {fromDelivery
              ? 'La salida ya se descontó en la entrega; aquí solo se suma a prestados.'
              : 'Se descuentan los llenos y se suman los balones a prestados en el inventario.'}
          </p>
        </form>
      </div>

      <aside className="xl:sticky xl:top-8">
        <LoansPanel loans={loans} onReturnLoan={onReturnLoan} />
      </aside>
    </div>
  )
}
