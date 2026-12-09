import { useCallback, useEffect, useState } from 'react'
import { Navigate, Outlet, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { CambiarPasswordModal } from './components/CambiarPasswordModal'
import { ProtectedRoute } from './components/ProtectedRoute'
import { Toast } from './components/Toast'
import { useAuth } from './context/AuthContext'
import { apiMessage, rows } from './api/client'
import { listRepartidores } from './api/auth'
import { createClient, listClients } from './api/clientes'
import { listPriceHistory, listProducts, updatePrice } from './api/productos'
import {
  createMovimiento,
  createPrestamo,
  devolverPrestamo,
  fetchStock,
  listMovimientos,
  listPrestamos,
} from './api/inventario'
import { conciliarPago, listPagosFise, listVentas, registrarPago } from './api/ventas'
import {
  asignarPedido,
  conciliarCierre,
  createCierre,
  createPedido,
  entregarPedido,
  listCierres,
  listPedidos,
  listZonas,
  noEntregarPedido,
  reabrirPedido,
} from './api/reparto'
import { CargaInicial } from './pages/CargaInicial'
import { Clientes } from './pages/Clientes'
import { CierresCaja } from './pages/CierresCaja'
import { Dashboard } from './pages/Dashboard'
import { FiseInbox } from './pages/FiseInbox'
import { Login } from './pages/Login'
import { Pedidos } from './pages/Pedidos'
import { Productos } from './pages/Productos'
import { Reportes } from './pages/Reportes'
import { RouteToday } from './pages/RouteToday'
import { Usuarios } from './pages/Usuarios'
import { VentasCobros } from './pages/VentasCobros'
import { PanelInventario, GestionPrestamos, RegistrarPrestamo } from './pages/Inventario'
import { isoDate, startOfToday } from './lib/dates'
import { money } from './lib/format'
import { HOME_BY_ROLE, ROLES } from './lib/roles'

const VIEW_BY_PATH = {
  '/dashboard': 'dashboard',
  '/cierres-caja': 'cierres-caja',
  '/ruta': 'ruta',
  '/pedidos': 'pedidos',
  '/prestamos': 'prestamo',
  '/inventario': 'inventario',
  '/prestamos/gestion': 'gestion-prestamos',
  '/fise': 'fise',
  '/ventas': 'ventas',
  '/clientes': 'clientes',
  '/productos': 'productos',
  '/reportes': 'reportes',
  '/carga-inicial': 'carga-inicial',
  '/usuarios': 'usuarios',
}

const PAGE_TITLES = {
  dashboard: 'Dashboard',
  'cierres-caja': 'Cierre de caja',
  ruta: 'Mi ruta de hoy',
  pedidos: 'Pedidos y asignación',
  prestamo: 'Registrar préstamo',
  inventario: 'Panel de inventario',
  'gestion-prestamos': 'Gestión de préstamos',
  fise: 'Bandeja de vales FISE',
  ventas: 'Ventas y cobros',
  clientes: 'Clientes',
  productos: 'Maestro de productos',
  reportes: 'Reportes',
  'carga-inicial': 'Carga inicial',
  usuarios: 'Usuarios y roles',
}

const VENTA_ESTADO = {
  PAGADA: 'Pagada',
  PARCIAL: 'Pago parcial',
  FIADA: 'Fiado',
  ANULADA: 'Anulada',
}

const PEDIDO_ESTADO = {
  PENDIENTE: 'pendiente',
  ENTREGADO: 'entregado',
  NO_ENTREGADO: 'no-entregado',
}

const datePart = (value) => (value ? String(value).slice(0, 10) : '')
const num = (value) => Number(value || 0)

function normalizeProducts(list) {
  return list.map((item) => ({
    id: item.id,
    nombre: item.nombre,
    marca: item.marca,
    tipo: item.tipo_balon,
    tipoDisplay: item.tipo_balon_display || item.tipo_balon,
    tamano: item.tamano,
    precio: num(item.precio_actual),
    activo: item.activo,
    stockLlenos: num(item.stock_llenos),
    stockVacios: num(item.stock_vacios),
    stockPrestados: num(item.stock_prestados),
  }))
}

function normalizeClients(list) {
  return list.map((item) => ({
    id: item.id,
    nombre: item.nombre,
    documento: item.documento || '',
    telefono: item.telefono || '',
    direccion: item.direccion_referencia || '',
    tipo: item.tipo || 'IDENTIFICADO',
    activo: item.activo,
  }))
}

function normalizeStock(stock) {
  if (!stock?.productos) return []
  return stock.productos.map((item) => ({
    productoId: item.producto_id,
    llenos: num(item.llenos),
    vacios: num(item.vacios),
    prestados: num(item.prestados),
  }))
}

function normalizeMovements(list) {
  return list.map((item) => ({
    id: item.id,
    tipo: item.tipo_movimiento,
    tipoDisplay: item.tipo_movimiento_display,
    productoId: item.producto,
    productoNombre: item.producto_nombre,
    estadoBalon: item.estado_balon === 'VACIO' ? 'vacio' : 'lleno',
    cantidad: num(item.cantidad),
    usuario: item.usuario_nombre,
    fecha: item.fecha_hora,
    motivo: item.motivo || '',
  }))
}

function normalizeLoans(list, products) {
  const byId = new Map(products.map((product) => [product.id, product]))
  return list.map((item) => ({
    id: item.id,
    clienteId: item.cliente,
    cliente: item.cliente_nombre,
    documento: item.cliente_documento || '',
    telefono: item.cliente_telefono || '',
    productoId: item.producto,
    productoNombre: item.producto_nombre,
    marca: item.producto_marca,
    tipo: item.producto_tipo,
    tamano: byId.get(item.producto)?.tamano || '',
    cantidad: num(item.cantidad),
    repartidor: item.repartidor_nombre,
    fechaPrestamo: datePart(item.fecha_prestamo),
    compromiso: datePart(item.fecha_compromiso_devolucion),
    estado: item.estado,
    fechaDevolucion: datePart(item.fecha_devolucion),
    productoDevuelto: item.producto_devuelto,
    ventaOrigen: item.venta_origen,
    diasAtraso: num(item.dias_atraso),
    estaVencido: Boolean(item.esta_vencido),
  }))
}

function normalizeVentas(list) {
  return list.map((item) => ({
    id: item.id,
    clienteId: item.cliente,
    cliente: item.cliente_info?.nombre || 'Cliente ocasional',
    estado: item.estado,
    estadoLabel: VENTA_ESTADO[item.estado] || item.estado_display,
    total: num(item.total),
    pagado: num(item.total_pagado),
    saldo: num(item.saldo_pendiente),
    repartidor: item.repartidor_nombre || 'No asignado',
    compromiso: datePart(item.fecha_compromiso_pago),
    fechaLimite: datePart(item.fecha_limite_pago),
    diasAtraso: num(item.dias_atraso),
    estaVencida: Boolean(item.esta_vencida),
    pagos: item.pagos || [],
    detalles: item.detalles || [],
    clienteDocumento: item.cliente_info?.documento || '',
    esSaldoInicial: Boolean(item.es_saldo_inicial),
    fecha: datePart(item.fecha_hora),
  }))
}

function normalizePagosFise(list, ventas) {
  const ventasById = new Map(ventas.map((venta) => [venta.id, venta]))
  return list.map((pago) => {
    const venta = ventasById.get(pago.venta)
    return {
      id: pago.id,
      numero: `F-${String(pago.id).padStart(4, '0')}`,
      cliente: venta?.cliente || 'Cliente ocasional',
      fecha: datePart(pago.fecha_hora),
      venta: `V-${pago.venta_id ?? pago.venta}`,
      monto: num(pago.monto),
      metodo: pago.metodo,
      estado: pago.estado_conciliacion === 'CONCILIADO' ? 'conciliado' : 'pendiente',
      fechaConciliacion: datePart(pago.fecha_conciliacion),
      conciliadoPor: pago.conciliado_por_nombre || '',
      registradoPor: pago.registrado_por_nombre || '',
    }
  })
}

function normalizePedidos(list, ventas, loans) {
  const ventasById = new Map(ventas.map((venta) => [venta.id, venta]))
  return list.map((pedido, index) => {
    const venta = pedido.venta ? ventasById.get(pedido.venta) : null
    const pagos = venta?.pagos || []
    const suma = (metodo) =>
      pagos.filter((pago) => pago.metodo === metodo).reduce((total, pago) => total + num(pago.monto), 0)
    const prestamoGenerado = loans.some(
      (loan) => loan.ventaOrigen === pedido.venta && loan.estado === 'ACTIVO',
    )
    const detalles = pedido.detalles || []
    return {
      id: pedido.id,
      seq: index + 1,
      cliente: pedido.cliente_nombre || 'Cliente ocasional',
      direccion: pedido.direccion,
      referencia: pedido.referencia || '',
      zona: pedido.zona_nombre,
      repartidorId: pedido.repartidor,
      repartidor: pedido.repartidor_nombre,
      fecha: datePart(pedido.fecha),
      estado: PEDIDO_ESTADO[pedido.estado] || pedido.estado,
      motivoNoEntrega: pedido.motivo_no_entrega || '',
      total: num(pedido.total),
      productoId: detalles[0]?.producto ?? null,
      productoNombre: detalles.map((item) => item.producto_nombre).join(', '),
      cantidad: detalles.reduce((total, item) => total + num(item.cantidad), 0),
      detalles,
      ventaId: pedido.venta,
      pago: venta
        ? {
            estado: venta.estadoLabel,
            efectivo: suma('EFECTIVO'),
            yape: suma('YAPE'),
            vales: pagos.filter((pago) => pago.metodo === 'FISE').length,
            saldo: venta.saldo,
            vacio: !prestamoGenerado,
          }
        : null,
      prestamoRegistrado: prestamoGenerado,
    }
  })
}

function normalizeCierres(list) {
  return list.map((item) => ({
    id: item.id,
    fecha: item.fecha,
    repartidorId: item.repartidor,
    repartidor: item.repartidor_nombre || 'Sin asignar',
    totalVentas: num(item.total_ventas),
    totalEfectivo: num(item.total_efectivo),
    totalYape: num(item.total_yape),
    totalFise: num(item.total_fise_pendiente),
    totalFiado: num(item.total_fiado),
    efectivoEntregado: num(item.efectivo_entregado),
    diferencia: num(item.diferencia),
    estado: item.estado,
  }))
}

function normalizePriceHistory(list) {
  return list.map((item) => ({
    id: item.id,
    productoId: item.producto,
    precio: num(item.precio),
    fechaInicio: item.fecha_inicio,
    fechaFin: item.fecha_fin,
  }))
}

function AppLayout() {
  return (
    <AppShell>
      <Outlet />
    </AppShell>
  )
}

function HomeRedirect() {
  const { role } = useAuth()
  return <Navigate to={HOME_BY_ROLE[role] ?? '/login'} replace />
}

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const { role, user, status, refreshUser, logout } = useAuth()
  const view = VIEW_BY_PATH[location.pathname] ?? 'ruta'

  const [products, setProducts] = useState([])
  const [inventory, setInventory] = useState([])
  const [clients, setClients] = useState([])
  const [movements, setMovements] = useState([])
  const [loans, setLoans] = useState([])
  const [sales, setSales] = useState([])
  const [vales, setVales] = useState([])
  const [orders, setOrders] = useState([])
  const [allOrders, setAllOrders] = useState([])
  const [cierres, setCierres] = useState([])
  const [zonas, setZonas] = useState([])
  const [repartidores, setRepartidores] = useState([])
  const [priceHistory, setPriceHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [toast, setToast] = useState(null)

  const sessionNombre = user?.nombre_completo || user?.username || 'Usuario'
  const currentRepartidor =
    role === ROLES.REPARTIDOR
      ? { id: user?.id, nombre_completo: sessionNombre }
      : null

  useEffect(() => {
    document.title = `${PAGE_TITLES[view]} | FranNico GLP`
    window.scrollTo({ top: 0 })
  }, [view])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const today = isoDate(startOfToday())
      const settled = await Promise.allSettled([
        listProducts(),
        fetchStock(),
        listClients({ page_size: 200 }),
        listMovimientos({ page_size: 200 }),
        listPrestamos({ page_size: 200 }),
        listVentas({ page_size: 200 }),
        listPagosFise({ page_size: 200 }),
        listPedidos({ fecha: today, page_size: 200 }),
        listPedidos({ page_size: 200 }),
        listCierres({ page_size: 100 }),
        listZonas(),
        listRepartidores(),
        listPriceHistory({ page_size: 200 }),
      ])
      const value = (index, fallback) =>
        settled[index].status === 'fulfilled' ? settled[index].value : fallback
      const invalid = settled.findIndex(
        (item, index) => item.status === 'rejected' && [0, 1, 2, 3, 4, 5].includes(index),
      )
      if (invalid !== -1) {
        setError(apiMessage(settled[invalid].reason, 'No se pudo cargar la información desde el backend.'))
      } else {
        setError('')
      }

      const productList = normalizeProducts(rows(value(0, { data: [] }).data))
      const stockList = normalizeStock(value(1, { data: null }).data)
      const clientList = normalizeClients(rows(value(2, { data: [] }).data))
      const movementList = normalizeMovements(rows(value(3, { data: [] }).data))
      const loanList = normalizeLoans(rows(value(4, { data: [] }).data), productList)
      const saleList = normalizeVentas(rows(value(5, { data: [] }).data))
      const fiseList = normalizePagosFise(rows(value(6, { data: [] }).data), saleList)

      setProducts(productList)
      setInventory(stockList)
      setClients(clientList)
      setMovements(movementList)
      setLoans(loanList)
      setSales(saleList)
      setVales(fiseList)
      setOrders(normalizePedidos(rows(value(7, { data: [] }).data), saleList, loanList))
      setAllOrders(normalizePedidos(rows(value(8, { data: [] }).data), saleList, loanList))
      setCierres(normalizeCierres(rows(value(9, { data: [] }).data)))
      setZonas(rows(value(10, { data: [] }).data))
      setRepartidores(rows(value(11, { data: [] }).data))
      setPriceHistory(normalizePriceHistory(rows(value(12, { data: [] }).data)))
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cargar la información desde el backend.'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // App se monta antes de que AuthContext termine de validar la cookie.
    // Cargar aquí sin sesión deja todas las listas vacías (repartidores incluidos)
    // y no se corrige al hacer login. Esperamos a tener sesión autenticada.
    if (status !== 'authenticated') {
      setLoading(false)
      setError('')
      return
    }
    loadData()
  }, [loadData, status])

  function showToast(message, tone = 'success') {
    setToast({ id: Date.now(), message, tone })
  }

  async function handlePasswordChanged() {
    await refreshUser()
    showToast('Contraseña actualizada correctamente.')
  }

  async function handleForcedLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  async function runAction(request, message) {
    setSubmitting(true)
    setError('')
    try {
      const response = await request()
      await loadData()
      showToast(typeof message === 'function' ? message(response.data) : message)
      return response.data
    } catch (requestError) {
      const detail = apiMessage(requestError, 'No se pudo completar la operación.')
      setError(detail)
      showToast(detail, 'info')
      return null
    } finally {
      setSubmitting(false)
    }
  }

  async function handleSaveDelivery(orderId, payload) {
    const data = await runAction(
      () =>
        entregarPedido(orderId, {
          client_uuid: payload.client_uuid,
          vacio: payload.vacio,
          efectivo: payload.efectivo,
          yape: payload.yape,
          vales: payload.vales,
          numero_operacion: payload.numeroOperacion,
        }),
      (response) => {
        const balanceText = response?.venta ? ` Venta #${response.venta} registrada.` : ''
        const fiseText = payload.vales > 0 ? ` ${payload.vales} vale(s) FISE en conciliación.` : ''
        const loanText = payload.vacio ? '' : ' El préstamo quedó registrado automáticamente.'
        return `Entrega guardada.${balanceText}${fiseText}${loanText}`
      },
    )
    if (data && !payload.vacio) navigate('/prestamos/gestion')
  }

  async function handleFailDelivery(orderId, reason) {
    await runAction(
      () => noEntregarPedido(orderId, reason),
      'El pedido quedó marcado como no entregado.',
    )
  }

  async function handleReopen(orderId) {
    await runAction(() => reabrirPedido(orderId), 'El pedido volvió a la ruta activa.')
  }

  async function handleCreateLoan(payload) {
    const data = await runAction(
      () =>
        createPrestamo({
          cliente: payload.clienteId,
          producto: payload.productoId,
          cantidad: payload.cantidad,
          repartidor: payload.repartidor || currentRepartidor?.id || null,
          fecha_compromiso_devolucion: payload.compromiso,
        }),
      (response) => {
        const product = products.find((item) => item.id === payload.productoId)
        return `Préstamo #${response?.id ?? ''} registrado para ${payload.cliente}: ${payload.cantidad} × ${product?.nombre ?? 'balón'}.`
      },
    )
    if (data) navigate('/prestamos/gestion')
  }

  async function handleReturnLoan(loanId, productoDevuelto) {
    await runAction(
      () => devolverPrestamo(loanId, productoDevuelto ? { producto_devuelto: productoDevuelto } : {}),
      'Devolución registrada. Los balones pasaron a vacíos.',
    )
  }

  async function handleRegisterMovement(payload) {
    await runAction(
      () =>
        createMovimiento({
          producto: payload.productoId,
          tipo_movimiento: payload.tipo,
          estado_balon: payload.estadoBalon === 'vacio' ? 'VACIO' : 'LLENO',
          cantidad: payload.cantidad,
          motivo: payload.motivo,
        }),
      `${payload.tipo === 'SALIDA' ? 'Salida' : 'Movimiento'} de ${payload.cantidad} balones registrado.`,
    )
  }

  async function handleUpdatePrice(productId, newPrice, effectiveDate) {
    await runAction(
      () => updatePrice(productId, { nuevo_precio: newPrice, fecha_inicio: effectiveDate }),
      `Precio actualizado a ${money(newPrice)}.`,
    )
  }

  async function handleConciliate(valeId) {
    await runAction(() => conciliarPago(valeId), 'Vale FISE conciliado con el SMS del dueño.')
  }

  async function handleRegistrarPago(ventaId, payload) {
    return runAction(
      () => registrarPago(ventaId, payload),
      (response) => {
        const pagos = response?.pagos ?? (response?.pago ? [response.pago] : [])
        const total = pagos.reduce((sum, pago) => sum + Number(pago.monto || 0), 0)
        return `Pago de ${money(total)} registrado. Saldo actual: ${money(
          response?.venta?.saldo_pendiente,
        )}.`
      },
    )
  }

  async function handleCreateCierre() {
    await runAction(
      () => createCierre({ fecha: isoDate(startOfToday()) }),
      'Cierre de caja registrado. Queda pendiente de conciliación.',
    )
  }

  async function handleConciliarCierre(cierreId, payload) {
    return runAction(
      () => conciliarCierre(cierreId, payload),
      'Cierre conciliado por el dueño.',
    )
  }

  async function handleCreatePedido(payload) {
    const data = await runAction(
      () => createPedido(payload),
      (response) => `Pedido #${response?.id ?? ''} registrado correctamente.`,
    )
    return data
  }

  async function handleAsignarPedido(pedidoId, repartidorId) {
    await runAction(() => asignarPedido(pedidoId, repartidorId), 'Repartidor asignado al pedido.')
  }

  async function handleCreateClient(payload) {
    const data = await runAction(() => createClient(payload), 'Cliente registrado correctamente.')
    return data
  }

  const todayCierre = cierres.find((item) => item.fecha === isoDate(startOfToday())) || null

  return (
    <>
      {error ? (
        <div className="mx-auto mt-4 w-full max-w-[1320px] px-4 sm:px-6 lg:px-10">
          <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">
            {error}
          </p>
        </div>
      ) : null}
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute><AppLayout /></ProtectedRoute>}>
          <Route path="/" element={<HomeRedirect />} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN]}>
                <Dashboard
                  products={products}
                  loans={loans}
                  sales={sales}
                  orders={allOrders}
                  vales={vales}
                  cierres={cierres}
                  loading={loading}
                  onRefresh={loadData}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cierres-caja"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN]}>
                <CierresCaja
                  repartidores={repartidores}
                  submitting={submitting}
                  onConciliar={handleConciliarCierre}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ruta"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN, ROLES.REPARTIDOR]}>
                <RouteToday
                  orders={orders}
                  cierre={todayCierre}
                  products={products}
                  clients={clients}
                  loading={loading}
                  onSaveDelivery={handleSaveDelivery}
                  onFailDelivery={handleFailDelivery}
                  onReopen={handleReopen}
                  onCreatePedido={handleCreatePedido}
                  onCreateCierre={handleCreateCierre}
                  canConciliar={role === ROLES.ADMIN}
                  puedeCrearCierre={role === ROLES.REPARTIDOR}
                  puedeCrearPedido={role === ROLES.REPARTIDOR}
                  repartidorNombre={role === ROLES.REPARTIDOR ? sessionNombre : 'Vista del dueño'}
                  submitting={submitting}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/pedidos"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN, ROLES.SECRETARIA]}>
                <Pedidos
                  orders={allOrders}
                  clients={clients}
                  products={products}
                  zonas={zonas}
                  repartidores={repartidores}
                  loading={loading}
                  submitting={submitting}
                  onCreate={handleCreatePedido}
                  onAssign={handleAsignarPedido}
                  onCreateClient={handleCreateClient}
                  canAssign={[ROLES.ADMIN, ROLES.SECRETARIA].includes(role)}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/prestamos"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN, ROLES.REPARTIDOR]}>
                <RegistrarPrestamo
                  clients={clients}
                  products={products}
                  repartidores={repartidores}
                  currentRepartidor={currentRepartidor}
                  submitting={submitting}
                  onSaveLoan={handleCreateLoan}
                  onCancel={() => navigate('/ruta')}
                  onCreateClient={handleCreateClient}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/inventario"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN, ROLES.ALMACEN, ROLES.CHOFER]}>
                <PanelInventario
                  inventory={inventory}
                  products={products}
                  movements={movements}
                  priceHistory={priceHistory}
                  onRegisterMovement={handleRegisterMovement}
                  onUpdatePrice={handleUpdatePrice}
                  canUpdatePrice={[ROLES.ADMIN, ROLES.ALMACEN].includes(role)}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/prestamos/gestion"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN, ROLES.REPARTIDOR]}>
                <GestionPrestamos
                  loans={loans}
                  products={products}
                  submitting={submitting}
                  onReturnLoan={handleReturnLoan}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/fise"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN]}>
                <FiseInbox vales={vales} onConciliate={handleConciliate} submitting={submitting} />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ventas"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN, ROLES.REPARTIDOR]}>
                <VentasCobros
                  repartidores={repartidores}
                  submitting={submitting}
                  role={role}
                  onRegistrarPago={handleRegistrarPago}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/clientes"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN, ROLES.ALMACEN]}>
                <Clientes />
              </ProtectedRoute>
            }
          />
          <Route
            path="/productos"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN, ROLES.ALMACEN]}>
                <Productos />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reportes"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN]}>
                <Reportes
                  products={products}
                  inventory={inventory}
                  sales={sales}
                  vales={vales}
                  loans={loans}
                  movements={movements}
                  orders={allOrders}
                  cierres={cierres}
                  loading={loading}
                  onNotify={showToast}
                />
              </ProtectedRoute>
            }
          />
          <Route
            path="/carga-inicial"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN]}>
                <CargaInicial />
              </ProtectedRoute>
            }
          />
          <Route
            path="/usuarios"
            element={
              <ProtectedRoute roles={[ROLES.ADMIN]}>
                <Usuarios />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<HomeRedirect />} />
        </Route>
      </Routes>
      <Toast toast={toast} onClose={() => setToast(null)} />
      <CambiarPasswordModal
        open={Boolean(user?.debe_cambiar_password)}
        onChanged={handlePasswordChanged}
        onLogout={handleForcedLogout}
      />
    </>
  )
}
