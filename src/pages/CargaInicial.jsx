import { useCallback, useEffect, useState } from 'react'
import { Plus, Trash2, Warehouse } from 'lucide-react'
import { apiMessage } from '../api/client'
import { listClients } from '../api/clientes'
import { fetchInitialLoadStatus, fetchStock, sendInitialLoad } from '../api/inventario'
import { listProducts } from '../api/productos'
import { addDays, isoDate, startOfToday } from '../lib/dates'

function emptyLoan(productId = '') {
  return {
    cliente: '',
    producto: productId,
    cantidad: 1,
    fecha_prestamo: isoDate(startOfToday()),
    fecha_compromiso_devolucion: isoDate(addDays(startOfToday(), 7)),
  }
}

function emptyDebt() {
  return {
    cliente: '',
    monto: '',
    fecha_compromiso_pago: isoDate(addDays(startOfToday(), 7)),
    observacion: '',
  }
}

export function CargaInicial() {
  const [products, setProducts] = useState([])
  const [clients, setClients] = useState([])
  const [stock, setStock] = useState(null)
  const [counts, setCounts] = useState({})
  const [loans, setLoans] = useState([])
  const [debts, setDebts] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [registered, setRegistered] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [productsResponse, clientsResponse, stockResponse, statusResponse] = await Promise.all([
        listProducts(),
        listClients(),
        fetchStock(),
        fetchInitialLoadStatus(),
      ])
      const productList = Array.isArray(productsResponse.data)
        ? productsResponse.data
        : productsResponse.data.results ?? []
      const clientList = Array.isArray(clientsResponse.data)
        ? clientsResponse.data
        : clientsResponse.data.results ?? []
      setProducts(productList)
      setClients(clientList)
      setStock(stockResponse.data)
      // El backend es la fuente de verdad de la marca única de carga inicial.
      setRegistered(Boolean(statusResponse.data.registrada))
      setCounts((current) => {
        const next = { ...current }
        productList.forEach((product) => {
          if (!next[product.id]) next[product.id] = { llenos: 0, vacios: 0 }
        })
        return next
      })
      if (productList.length > 0) {
        setLoans((current) => (current.length > 0 ? current : [emptyLoan(productList[0].id)]))
      }
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cargar la información inicial.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  function updateCount(productId, field, value) {
    setCounts((current) => ({
      ...current,
      [productId]: {
        llenos: 0,
        vacios: 0,
        ...current[productId],
        [field]: Math.max(0, Number(value) || 0),
      },
    }))
  }

  function updateLoan(index, field, value) {
    setLoans((current) =>
      current.map((loan, loanIndex) => (loanIndex === index ? { ...loan, [field]: value } : loan)),
    )
  }

  function updateDebt(index, field, value) {
    setDebts((current) =>
      current.map((debt, debtIndex) => (debtIndex === index ? { ...debt, [field]: value } : debt)),
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSubmitting(true)

    const items = products.map((product) => ({
      producto: product.id,
      llenos: counts[product.id]?.llenos ?? 0,
      vacios: counts[product.id]?.vacios ?? 0,
    }))
    const prestamos = loans
      .filter((loan) => loan.cliente && loan.producto && Number(loan.cantidad) > 0)
      .map((loan) => ({
        cliente: Number(loan.cliente),
        producto: Number(loan.producto),
        cantidad: Number(loan.cantidad),
        fecha_prestamo: loan.fecha_prestamo,
        fecha_compromiso_devolucion: loan.fecha_compromiso_devolucion || null,
      }))

    const deudas = debts
      .filter((debt) => debt.cliente && Number(debt.monto) > 0)
      .map((debt) => ({
        cliente: Number(debt.cliente),
        monto: Number(debt.monto),
        fecha_compromiso_pago: debt.fecha_compromiso_pago || null,
        observacion: debt.observacion.trim(),
      }))

    try {
      const { data } = await sendInitialLoad({ items, prestamos, deudas })
      setNotice(data.mensaje ?? 'Carga inicial registrada.')
      setRegistered(true)
      await load()
    } catch (requestError) {
      const message = apiMessage(requestError, 'No se pudo registrar la carga inicial.')
      setError(message)
      if (requestError.response?.data?.registrada || message.includes('ya fue registrada')) {
        setRegistered(true)
        await load()
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <header className="border-b border-linea pb-4">
        <p className="eyebrow">Módulo de inventario / FranNico GLP</p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-tinta sm:text-3xl">Carga inicial</h1>
        <p className="mt-1 text-sm leading-relaxed text-acero">
          Registra una sola vez el stock de apertura y los préstamos que ya estaban vigentes antes de iniciar el sistema.
        </p>
      </header>

      {error ? (
        <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-[3px] border border-pino/30 bg-pino-soft px-4 py-3 text-sm text-pino" role="status">
          {notice}
        </p>
      ) : null}

      {registered ? (
        <div className="rounded-[3px] border border-pino/30 bg-pino-soft px-4 py-3 text-sm text-pino">
          La carga inicial ya quedó registrada. Para corregir el stock usa movimientos de almacén; este formulario queda cerrado para evitar duplicar existencias.
        </div>
      ) : null}

      {stock ? (
        <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
          <div className="flex items-center gap-2 border-b border-linea px-4 py-3 sm:px-5">
            <Warehouse className="h-4 w-4 text-flame" />
            <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-tinta">Stock actual del sistema</h2>
          </div>
          <div className="grid grid-cols-2 gap-px bg-linea sm:grid-cols-4">
            {[
              ['Llenos', stock.totales_globales?.total_llenos],
              ['Vacíos', stock.totales_globales?.total_vacios],
              ['Prestados', stock.totales_globales?.total_prestados],
              ['Total de envases', stock.totales_globales?.gran_total],
            ].map(([label, value]) => (
              <div key={label} className="bg-papel px-4 py-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-acero">{label}</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums text-tinta">{value ?? 0}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {loading ? (
        <p className="px-1 py-10 text-center text-sm text-acero">Cargando catálogo y clientes…</p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
            <div className="border-b border-linea px-4 py-3 sm:px-5">
              <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">1. Existencias por producto</h2>
              <p className="mt-0.5 text-xs text-acero">Solo balones que físicamente están en almacén al abrir el sistema.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                  <tr>
                    <th className="px-4 py-3 sm:px-5">Producto</th>
                    <th className="w-32 px-4 py-3 text-right">Llenos</th>
                    <th className="w-32 px-4 py-3 text-right sm:px-5">Vacíos</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-linea">
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td className="px-4 py-3 sm:px-5">
                        <p className="font-semibold text-tinta">{product.nombre}</p>
                        <p className="mt-0.5 text-xs text-acero">
                          {product.marca} · {product.tamano} · {product.tipo_balon.toUpperCase()}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          disabled={registered}
                          aria-label={`Llenos de ${product.nombre}`}
                          value={counts[product.id]?.llenos ?? 0}
                          onChange={(event) => updateCount(product.id, 'llenos', event.target.value)}
                          className="field-control h-11 w-24 text-right tabular-nums"
                        />
                      </td>
                      <td className="px-4 py-3 text-right sm:px-5">
                        <input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          disabled={registered}
                          aria-label={`Vacíos de ${product.nombre}`}
                          value={counts[product.id]?.vacios ?? 0}
                          onChange={(event) => updateCount(product.id, 'vacios', event.target.value)}
                          className="field-control h-11 w-24 text-right tabular-nums"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
              <div>
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">2. Préstamos vigentes (opcional)</h2>
                <p className="mt-0.5 text-xs text-acero">
                  Balones que ya están en poder de clientes. Se descuentan de tu stock inicial, no se suman dos veces.
                </p>
              </div>
              <button
                type="button"
                disabled={registered || products.length === 0 || clients.length === 0}
                onClick={() => setLoans((current) => [...current, emptyLoan(products[0]?.id ?? '')])}
                className="btn-secondary text-sm"
              >
                <Plus className="h-4 w-4" /> Agregar préstamo
              </button>
            </div>

            {loans.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-acero">No hay préstamos iniciales registrados.</p>
            ) : (
              <div className="divide-y divide-linea">
                {loans.map((loan, index) => (
                  <div key={index} className="grid gap-3 px-4 py-4 sm:grid-cols-2 lg:grid-cols-5 sm:px-5">
                    <label className="block">
                      <span className="field-label">Cliente</span>
                      <select
                        required
                        disabled={registered}
                        value={loan.cliente}
                        onChange={(event) => updateLoan(index, 'cliente', event.target.value)}
                        className="field-control h-11"
                      >
                        <option value="">Seleccionar…</option>
                        {clients.map((client) => (
                          <option key={client.id} value={client.id}>{client.nombre}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="field-label">Producto</span>
                      <select
                        required
                        disabled={registered}
                        value={loan.producto}
                        onChange={(event) => updateLoan(index, 'producto', event.target.value)}
                        className="field-control h-11"
                      >
                        <option value="">Seleccionar…</option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>{product.nombre}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="field-label">Cantidad</span>
                      <input
                        type="number"
                        min="1"
                        required
                        disabled={registered}
                        value={loan.cantidad}
                        onChange={(event) => updateLoan(index, 'cantidad', event.target.value)}
                        className="field-control h-11 text-right tabular-nums"
                      />
                    </label>
                    <label className="block">
                      <span className="field-label">Fecha del préstamo</span>
                      <input
                        type="date"
                        disabled={registered}
                        value={loan.fecha_prestamo}
                        onChange={(event) => updateLoan(index, 'fecha_prestamo', event.target.value)}
                        className="field-control h-11"
                      />
                    </label>
                    <div className="flex items-end gap-2">
                      <label className="block flex-1">
                        <span className="field-label">Devolución comprometida</span>
                        <input
                          type="date"
                          disabled={registered}
                          value={loan.fecha_compromiso_devolucion}
                          onChange={(event) => updateLoan(index, 'fecha_compromiso_devolucion', event.target.value)}
                          className="field-control h-11"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={registered}
                        onClick={() => setLoans((current) => current.filter((_, loanIndex) => loanIndex !== index))}
                        className="grid h-11 w-11 shrink-0 place-items-center rounded-[3px] border border-linea text-acero hover:bg-neblina hover:text-flame disabled:opacity-50"
                        aria-label={`Quitar préstamo ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
              <div>
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">
                  3. Deudas vigentes (opcional)
                </h2>
                <p className="mt-0.5 text-xs text-acero">
                  Saldos que los clientes ya adeudaban. Se registran como ventas fiadas de saldo inicial, sin productos ni movimientos.
                </p>
              </div>
              <button
                type="button"
                disabled={registered || clients.length === 0}
                onClick={() => setDebts((current) => [...current, emptyDebt()])}
                className="btn-secondary text-sm"
              >
                <Plus className="h-4 w-4" /> Agregar deuda
              </button>
            </div>

            {debts.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-acero">No hay deudas iniciales registradas.</p>
            ) : (
              <div className="divide-y divide-linea">
                {debts.map((debt, index) => (
                  <div key={index} className="grid gap-3 px-4 py-4 sm:grid-cols-2 lg:grid-cols-5 sm:px-5">
                    <label className="block">
                      <span className="field-label">Cliente</span>
                      <select
                        required
                        disabled={registered}
                        value={debt.cliente}
                        onChange={(event) => updateDebt(index, 'cliente', event.target.value)}
                        className="field-control h-11"
                      >
                        <option value="">Seleccionar…</option>
                        {clients.map((client) => (
                          <option key={client.id} value={client.id}>{client.nombre}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block">
                      <span className="field-label">Monto adeudado (S/)</span>
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        disabled={registered}
                        value={debt.monto}
                        onChange={(event) => updateDebt(index, 'monto', event.target.value)}
                        className="field-control h-11 text-right tabular-nums"
                      />
                    </label>
                    <label className="block">
                      <span className="field-label">Fecha compromiso de pago</span>
                      <input
                        type="date"
                        disabled={registered}
                        value={debt.fecha_compromiso_pago}
                        onChange={(event) => updateDebt(index, 'fecha_compromiso_pago', event.target.value)}
                        className="field-control h-11"
                      />
                    </label>
                    <label className="block lg:col-span-2">
                      <span className="field-label">Observación</span>
                      <div className="flex items-end gap-2">
                        <input
                          type="text"
                          disabled={registered}
                          value={debt.observacion}
                          onChange={(event) => updateDebt(index, 'observacion', event.target.value)}
                          placeholder="Ej. saldo de entrega de julio"
                          className="field-control h-11"
                        />
                        <button
                          type="button"
                          disabled={registered}
                          onClick={() => setDebts((current) => current.filter((_, debtIndex) => debtIndex !== index))}
                          className="grid h-11 w-11 shrink-0 place-items-center rounded-[3px] border border-linea text-acero hover:bg-neblina hover:text-flame disabled:opacity-50"
                          aria-label={`Quitar deuda ${index + 1}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </label>
                  </div>
                ))}
              </div>
            )}
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea pt-4">
            <p className="text-xs text-acero">
              Esta acción no se puede repetir. Revisa las cantidades antes de confirmar.
            </p>
            <button type="submit" disabled={registered || submitting || products.length === 0} className="btn-primary">
              {submitting ? 'Registrando…' : 'Registrar carga inicial'}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
