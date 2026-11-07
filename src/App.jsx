import { useEffect, useRef, useState } from 'react'
import { AppShell } from './components/AppShell'
import { Toast } from './components/Toast'
import { FiseInbox } from './pages/FiseInbox'
import { InventoryPanel } from './pages/InventoryPanel'
import { RegisterLoan } from './pages/RegisterLoan'
import { RouteToday } from './pages/RouteToday'
import { PanelInventario, GestionPrestamos, RegistrarPrestamo } from './pages/Inventario'
import {
  PRODUCTS,
  initialFise,
  initialInventory,
  initialLoans,
  initialMovements,
  initialOrders,
} from './data/mock'
import { dueInfo, isoDate, shortDate, startOfToday } from './lib/dates'
import { money } from './lib/format'

const PAGE_TITLES = {
  ruta: 'Mi ruta de hoy',
  prestamo: 'Registrar préstamo',
  inventario: 'Panel de inventario',
  'gestion-prestamos': 'Gestión de préstamos',
  fise: 'Bandeja de vales FISE',
}

export default function App() {
  const [view, setView] = useState('ruta')
  const [products, setProducts] = useState(PRODUCTS)
  const [orders, setOrders] = useState(initialOrders)
  const [inventory, setInventory] = useState(initialInventory)
  const [loans, setLoans] = useState(initialLoans)
  const [vales, setVales] = useState(initialFise)
  const [movements, setMovements] = useState(initialMovements)
  const [loanDraft, setLoanDraft] = useState(null)
  const [toast, setToast] = useState(null)

  const toastTimer = useRef(null)
  const nextVale = useRef(2482)
  const nextLoan = useRef(1046)

  useEffect(() => {
    document.title = `${PAGE_TITLES[view]} | FranNico GLP`
    window.scrollTo({ top: 0 })
  }, [view])

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current)
    },
    [],
  )

  function showToast(message, tone = 'success') {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), message, tone })
    toastTimer.current = window.setTimeout(() => setToast(null), 5000)
  }

  function closeToast() {
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    setToast(null)
  }

  function navigate(nextView) {
    setLoanDraft(null)
    setView(nextView)
  }

  function updateStock(productoId, changes) {
    setInventory((current) =>
      current.map((row) => {
        if (row.productoId !== productoId) return row
        const next = { ...row }
        Object.entries(changes).forEach(([key, delta]) => {
          next[key] = Math.max(0, next[key] + delta)
        })
        return next
      }),
    )
  }

  function handleSaveDelivery(orderId, payload, options = {}) {
    const order = orders.find((item) => item.id === orderId)
    if (!order) return

    setOrders((current) =>
      current.map((item) => (item.id === orderId ? { ...item, estado: 'entregado', pago: payload } : item)),
    )

    const stockChanges = { llenos: -order.cantidad }
    if (payload.vacio) stockChanges.vacios = order.cantidad
    updateStock(order.productoId, stockChanges)

    if (payload.vales > 0) {
      const product = PRODUCTS.find((item) => item.id === order.productoId)
      const created = Array.from({ length: payload.vales }, (_, index) => ({
        id: `fise-live-${Date.now()}-${index}`,
        numero: `V-${nextVale.current++}`,
        clienteId: order.clienteId,
        cliente: order.cliente,
        fecha: isoDate(startOfToday()),
        venta: order.id,
        monto: 20,
        estado: 'pendiente',
        repartidor: 'Luis Chávez',
        conciliadoEn: '',
        producto: product?.nombre ?? '',
      }))
      setVales((current) => [...created, ...current])
    }

    const balanceText = payload.saldo > 0 ? ` Quedó un saldo de ${money(payload.saldo)}.` : ''
    const fiseText = payload.vales > 0 ? ` ${payload.vales} vale(s) FISE en conciliación.` : ''
    showToast(`Venta de ${order.cliente} guardada.${balanceText}${fiseText}`)

    if (options.goToLoan) {
      setLoanDraft({
        clienteId: order.clienteId,
        productoId: order.productoId,
        cantidad: order.cantidad,
        entregaId: order.id,
        fromDelivery: true,
      })
      setView('prestamo')
    }
  }

  function handleStartLoan(order) {
    setLoanDraft({
      clienteId: order.clienteId,
      productoId: order.productoId,
      cantidad: order.cantidad,
      entregaId: order.id,
      fromDelivery: true,
    })
    setView('prestamo')
  }

  function handleFailDelivery(orderId, reason) {
    const order = orders.find((item) => item.id === orderId)
    setOrders((current) =>
      current.map((item) =>
        item.id === orderId ? { ...item, estado: 'no-entregado', motivoNoEntrega: reason } : item,
      ),
    )
    showToast(`Pedido de ${order?.cliente ?? 'cliente'} marcado como no entregado.`, 'info')
  }

  function handleReopen(orderId) {
    setOrders((current) =>
      current.map((item) =>
        item.id === orderId ? { ...item, estado: 'pendiente', motivoNoEntrega: '' } : item,
      ),
    )
    showToast('El pedido volvió a la ruta activa.', 'info')
  }

  function handleSaveLoan(payload) {
    const loan = {
      id: `P-${nextLoan.current++}`,
      ...payload,
      clienteId: payload.clienteId,
      estado: 'ACTIVO',
    }
    setLoans((current) => [loan, ...current])
    const stockChanges =
      payload.origen === 'entrega-sin-vacio'
        ? { prestados: payload.cantidad }
        : { llenos: -payload.cantidad, prestados: payload.cantidad }
    updateStock(payload.productoId, stockChanges)

    if (payload.entregaId) {
      setOrders((current) =>
        current.map((order) =>
          order.id === payload.entregaId ? { ...order, prestamoRegistrado: true } : order,
        ),
      )
    }

    const due = dueInfo(payload.compromiso, payload.fechaPrestamo)
    showToast(`Préstamo registrado para ${payload.cliente}. Vence el ${shortDate(due.target)}.`)
  }

  function handleReturnLoan(loanId) {
    const loan = loans.find((item) => item.id === loanId)
    if (!loan) return
    setLoans((current) => current.filter((item) => item.id !== loanId))
    updateStock(loan.productoId, { prestados: -loan.cantidad, vacios: loan.cantidad })
    showToast(`Devolución registrada. Los balones de ${loan.cliente} pasaron a vacíos.`)
  }

  function handleRegisterMovement(payload) {
    const stockKey = payload.estadoBalon === 'lleno' ? 'llenos' : 'vacios'
    const delta = payload.tipo === 'INGRESO' ? payload.cantidad : -payload.cantidad
    updateStock(payload.productoId, { [stockKey]: delta })

    const newMovement = {
      id: `M-${Date.now()}`,
      tipo: payload.tipo,
      productoId: payload.productoId,
      estadoBalon: payload.estadoBalon,
      cantidad: payload.cantidad,
      usuario: 'Marco Ruiz',
      fecha: new Date().toISOString(),
      motivo: payload.motivo,
    }
    setMovements((current) => [newMovement, ...current])

    const product = PRODUCTS.find((item) => item.id === payload.productoId)
    const noun = payload.estadoBalon === 'lleno' ? 'llenos' : 'vacíos'
    showToast(
      `${payload.tipo === 'INGRESO' ? 'Ingreso' : 'Salida'} de ${payload.cantidad} ${noun} de ${product?.nombre} ${
        payload.tipo === 'INGRESO' ? 'registrado' : 'registrada'
      }.`,
    )
  }

  function handleUpdatePrice(productId, newPrice, effectiveDate) {
    setProducts((current) =>
      current.map((item) => (item.id === productId ? { ...item, precio: newPrice } : item)),
    )
    const product = products.find((item) => item.id === productId)
    showToast(`Precio de ${product?.nombre ?? 'producto'} actualizado a ${money(newPrice)}.`)
  }

  function handleConciliate(valeId) {
    const vale = vales.find((item) => item.id === valeId)
    if (!vale) return
    setVales((current) =>
      current.map((item) =>
        item.id === valeId ? { ...item, estado: 'conciliado', conciliadoEn: 'SMS del dueño' } : item,
      ),
    )
    showToast(`Vale ${vale.numero} conciliado. El pago quedó confirmado.`)
  }

  let page = null
  if (view === 'ruta') {
    page = (
      <RouteToday
        orders={orders}
        onSaveDelivery={handleSaveDelivery}
        onFailDelivery={handleFailDelivery}
        onReopen={handleReopen}
        onStartLoan={handleStartLoan}
      />
    )
  } else if (view === 'prestamo') {
    page = (
      <div className="space-y-6">
        <RegistrarPrestamo
          products={products}
          onSaveLoan={(payload) => {
            handleSaveLoan(payload)
            setView('gestion-prestamos')
          }}
        />
      </div>
    )
  } else if (view === 'inventario') {
    page = (
      <PanelInventario
        inventory={inventory}
        products={products}
        movements={movements}
        onRegisterMovement={handleRegisterMovement}
        onUpdatePrice={handleUpdatePrice}
      />
    )
  } else if (view === 'gestion-prestamos') {
    page = (
      <GestionPrestamos
        loans={loans}
        inventory={inventory}
        products={products}
        onReturnLoan={handleReturnLoan}
      />
    )
  } else {
    page = <FiseInbox vales={vales} onConciliate={handleConciliate} />
  }

  return (
    <>
      <AppShell currentView={view} onNavigate={navigate}>
        {page}
      </AppShell>
      <Toast toast={toast} onClose={closeToast} />
    </>
  )
}
