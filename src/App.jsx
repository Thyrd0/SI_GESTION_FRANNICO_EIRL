import { useEffect, useRef, useState } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { ProtectedRoute } from './components/ProtectedRoute'
import { Toast } from './components/Toast'
import { CargaInicial } from './pages/CargaInicial'
import { Clientes } from './pages/Clientes'
import { FiseInbox } from './pages/FiseInbox'
import { Login } from './pages/Login'
import { Productos } from './pages/Productos'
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

const VIEW_BY_PATH = {
  '/ruta': 'ruta',
  '/prestamos': 'prestamo',
  '/inventario': 'inventario',
  '/prestamos/gestion': 'gestion-prestamos',
  '/fise': 'fise',
  '/clientes': 'clientes',
  '/productos': 'productos',
  '/carga-inicial': 'carga-inicial',
}

const PAGE_TITLES = {
  ruta: 'Mi ruta de hoy',
  prestamo: 'Registrar préstamo',
  inventario: 'Panel de inventario',
  'gestion-prestamos': 'Gestión de préstamos',
  fise: 'Bandeja de vales FISE',
  clientes: 'Clientes',
  productos: 'Maestro de productos',
  'carga-inicial': 'Carga inicial',
}

function AppLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const view = VIEW_BY_PATH[location.pathname] ?? 'ruta'

  const [products, setProducts] = useState(PRODUCTS)
  const [orders, setOrders] = useState(initialOrders)
  const [inventory, setInventory] = useState(initialInventory)
  const [loans, setLoans] = useState(initialLoans)
  const [vales, setVales] = useState(initialFise)
  const [movements, setMovements] = useState(initialMovements)
  const [toast, setToast] = useState(null)

  const nextVale = useRef(2482)
  const nextLoan = useRef(1046)

  useEffect(() => {
    document.title = `${PAGE_TITLES[view]} | FranNico GLP`
    window.scrollTo({ top: 0 })
  }, [view])

  function showToast(message, tone = 'success') {
    setToast({ id: Date.now(), message, tone })
  }

  function closeToast() {
    setToast(null)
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
      navigate('/prestamos')
    }
  }

  function handleStartLoan() {
    navigate('/prestamos')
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

  function handleUpdatePrice(productId, newPrice) {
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

  return (
    <>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route path="/" element={<Navigate to="/ruta" replace />} />
          <Route
            path="/ruta"
            element={
              <RouteToday
                orders={orders}
                onSaveDelivery={handleSaveDelivery}
                onFailDelivery={handleFailDelivery}
                onReopen={handleReopen}
                onStartLoan={handleStartLoan}
              />
            }
          />
          <Route
            path="/prestamos"
            element={
              <ProtectedRoute roles={['ADMIN', 'REPARTIDOR']}>
                <RegistrarPrestamo
                  products={products}
                  onSaveLoan={(payload) => {
                    handleSaveLoan(payload)
                    navigate('/prestamos/gestion')
                  }}
                  onCancel={() => navigate('/ruta')}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventario"
            element={
              <ProtectedRoute roles={['ADMIN', 'ALMACEN']}>
                <PanelInventario
                  inventory={inventory}
                  products={products}
                  movements={movements}
                  onRegisterMovement={handleRegisterMovement}
                  onUpdatePrice={handleUpdatePrice}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/prestamos/gestion"
            element={
              <ProtectedRoute roles={['ADMIN', 'REPARTIDOR']}>
                <GestionPrestamos
                  loans={loans}
                  inventory={inventory}
                  products={products}
                  onReturnLoan={handleReturnLoan}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/fise"
            element={
              <ProtectedRoute roles={['ADMIN']}>
                <FiseInbox vales={vales} onConciliate={handleConciliate} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/clientes"
            element={
              <ProtectedRoute roles={['ADMIN', 'ALMACEN']}>
                <Clientes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/productos"
            element={
              <ProtectedRoute roles={['ADMIN', 'ALMACEN']}>
                <Productos />
              </ProtectedRoute>
            }
          />
          <Route
            path="/carga-inicial"
            element={
              <ProtectedRoute roles={['ADMIN']}>
                <CargaInicial />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/ruta" replace />} />
        </Route>
      </Routes>
      <Toast toast={toast} onClose={closeToast} />
    </>
  )
}
