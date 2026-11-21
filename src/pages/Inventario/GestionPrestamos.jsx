import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowDownLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Filter,
  PackageCheck,
  Phone,
  Search,
  User,
  X,
} from 'lucide-react'
import { Badge } from '../../components/Badge'
import { CylinderGlyph } from '../../components/CylinderGlyph'
import { Modal } from '../../components/Modal'
import { dueInfo, shortDate } from '../../lib/dates'
import { number } from '../../lib/format'

export function GestionPrestamos({
  loans: propLoans,
  products: propProducts,
  submitting = false,
  onReturnLoan,
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ACTIVOS') // 'ACTIVOS' | 'VENCIDOS' | 'TODOS' | 'DEVUELTOS'
  const [brandFilter, setBrandFilter] = useState('todas')

  // Modal para confirmar devolución
  const [returningLoan, setReturningLoan] = useState(null)
  const [productoDevuelto, setProductoDevuelto] = useState('')

  const activeLoans = propLoans || []
  const activeProducts = propProducts || []

  // Enriquecer préstamos con datos de cliente y producto y cálculo de atraso
  const enrichedLoans = useMemo(() => {
    return activeLoans.map((loan) => {
      const product = activeProducts.find((p) => p.id === loan.productoId)
      const client = {
        nombre: loan.cliente,
        documento: loan.documento || '---',
        telefono: loan.telefono || '---',
      }
      const due = dueInfo(loan.compromiso, loan.fechaPrestamo, 7)
      const isOverdue = loan.estado === 'ACTIVO' && (loan.estaVencido || due.diff < 0)
      const daysOverdue = isOverdue ? Math.abs(due.diff) : 0

      return {
        ...loan,
        product,
        client,
        due,
        isOverdue,
        daysOverdue,
      }
    })
  }, [activeLoans, activeProducts])

  // KPIs
  const stats = useMemo(() => {
    const activos = enrichedLoans.filter((l) => l.estado === 'ACTIVO')
    const vencidos = activos.filter((l) => l.isOverdue)
    const devueltos = enrichedLoans.filter((l) => l.estado === 'DEVUELTO')
    const balonesEnCalle = activos.reduce((acc, l) => acc + l.cantidad, 0)

    return {
      totalActivos: activos.length,
      totalVencidos: vencidos.length,
      balonesEnCalle,
      totalDevueltos: devueltos.length,
    }
  }, [enrichedLoans])

  // Filtrado
  const filteredLoans = useMemo(() => {
    const q = search.trim().toLowerCase()
    return enrichedLoans.filter((loan) => {
      // Filtro de búsqueda
      const matchSearch =
        !q ||
        loan.cliente?.toLowerCase().includes(q) ||
        loan.documento?.toLowerCase().includes(q) ||
        loan.productoNombre?.toLowerCase().includes(q) ||
        String(loan.id).includes(q)

      // Filtro de estado
      let matchStatus = true
      if (statusFilter === 'ACTIVOS') matchStatus = loan.estado === 'ACTIVO'
      else if (statusFilter === 'VENCIDOS') matchStatus = loan.estado === 'ACTIVO' && loan.isOverdue
      else if (statusFilter === 'DEVUELTOS') matchStatus = loan.estado === 'DEVUELTO'

      // Filtro de marca
      const matchBrand =
        brandFilter === 'todas' || loan.product?.marca?.toLowerCase() === brandFilter.toLowerCase()

      return matchSearch && matchStatus && matchBrand
    })
  }, [enrichedLoans, search, statusFilter, brandFilter])

  // Ejecución de la devolución (RN-16: se puede devolver otra marca del mismo tamaño)
  function handleConfirmReturn() {
    if (!returningLoan) return
    const destino = productoDevuelto ? Number(productoDevuelto) : returningLoan.productoId
    onReturnLoan?.(returningLoan.id, destino !== returningLoan.productoId ? destino : null)
    setReturningLoan(null)
    setProductoDevuelto('')
  }

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="border-b border-linea pb-4">
        <span className="eyebrow">Módulo de Inventario / FranNico GLP</span>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-tinta">
          Control y Gestión de Préstamos
        </h1>
        <p className="mt-1 text-sm text-acero">
          Seguimiento de envases prestados sin retorno de vacío, fechas compromiso y alertas de atraso (RN-03).
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-[3px] border border-linea bg-papel p-4 sm:p-5">
          <p className="eyebrow">Préstamos Activos</p>
          <p className="mt-2 font-display text-4xl sm:text-5xl font-bold text-tinta tabular-nums">
            {number(stats.totalActivos)}
          </p>
          <p className="mt-2 text-xs text-acero">En poder de clientes actualmente</p>
        </div>

        <div className="rounded-[3px] border border-flame/30 bg-flame/5 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-flame-dark">Vencidos / Con Atraso</p>
            <AlertTriangle className="h-4 w-4 text-flame" />
          </div>
          <p className="mt-2 font-display text-4xl sm:text-5xl font-bold text-flame tabular-nums">
            {number(stats.totalVencidos)}
          </p>
          <p className="mt-2 text-xs text-flame-dark">Superaron los 7 días o plazo pactado</p>
        </div>

        <div className="rounded-[3px] border border-linea bg-papel p-4 sm:p-5">
          <p className="eyebrow">Balones en la Calle</p>
          <p className="mt-2 font-display text-4xl sm:text-5xl font-bold text-brass tabular-nums">
            {number(stats.balonesEnCalle)}
          </p>
          <p className="mt-2 text-xs text-acero">Cilindros totales pendientes de recuperar</p>
        </div>

        <div className="rounded-[3px] border border-linea bg-papel p-4 sm:p-5">
          <p className="eyebrow">Préstamos Devueltos</p>
          <p className="mt-2 font-display text-4xl sm:text-5xl font-bold text-pino tabular-nums">
            {number(stats.totalDevueltos)}
          </p>
          <p className="mt-2 text-xs text-acero">Balones recuperados con éxito</p>
        </div>
      </div>

      {/* Barra de Filtros */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-papel p-3 rounded-[3px] border border-linea">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero/70" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por cliente, DNI, código de préstamo o producto..."
            className="h-10 w-full rounded-[3px] border border-linea bg-white pl-9 pr-3 text-sm text-tinta placeholder:text-acero/60 focus:border-lpg focus:ring-1 focus:ring-lpg"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Pestañas de estado */}
          <div className="flex rounded-[3px] border border-linea bg-neblina/40 p-0.5">
            {[
              { id: 'ACTIVOS', label: `Activos (${stats.totalActivos})` },
              { id: 'VENCIDOS', label: `Vencidos (${stats.totalVencidos})` },
              { id: 'DEVUELTOS', label: 'Devueltos' },
              { id: 'TODOS', label: 'Todos' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-[2px] transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-papel text-tinta shadow-sm'
                    : 'text-acero hover:text-tinta'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="h-9 rounded-[3px] border border-linea bg-white px-2 text-xs text-tinta focus:border-lpg"
          >
            <option value="todas">Todas las marcas</option>
            <option value="Solgas">Solgas</option>
            <option value="Masgas">Masgas</option>
          </select>
        </div>
      </div>

      {/* Tabla de Préstamos */}
      <div className="rounded-[3px] border border-linea bg-papel overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                <th className="py-3.5 px-4">Código / Cliente</th>
                <th className="py-3.5 px-3">Producto / Balón</th>
                <th className="py-3.5 px-3 text-center">Cant.</th>
                <th className="py-3.5 px-3">Fecha Préstamo</th>
                <th className="py-3.5 px-3">Fecha Compromiso</th>
                <th className="py-3.5 px-3">Estado / Días de Atraso</th>
                <th className="py-3.5 px-3">Repartidor</th>
                <th className="py-3.5 px-4 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-linea">
              {filteredLoans.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-acero">
                    No se encontraron préstamos que coincidan con los criterios seleccionados.
                  </td>
                </tr>
              ) : (
                filteredLoans.map((loan) => {
                  const isDevuelto = loan.estado === 'DEVUELTO'
                  return (
                    <tr
                      key={loan.id}
                      className={`hover:bg-neblina/30 transition-colors ${
                        loan.isOverdue ? 'bg-flame/[0.02]' : ''
                      }`}
                    >
                      {/* Cliente */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-tinta">{loan.cliente}</div>
                        <div className="text-xs text-acero flex items-center gap-2 mt-0.5">
                          <span>DNI/RUC: {loan.client?.documento || '---'}</span>
                          {loan.client?.telefono && (
                            <span className="flex items-center gap-0.5 text-lpg font-medium">
                              <Phone className="h-3 w-3" />
                              {loan.client.telefono}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Producto */}
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-1.5 font-medium text-tinta">
                          <CylinderGlyph className="h-4 w-2.5 text-lpg" />
                          <span>{loan.product?.nombre || 'Balón de Gas'}</span>
                        </div>
                        <div className="text-xs text-acero mt-0.5">
                          {loan.product?.marca} • Válvula {loan.product?.tipo}
                        </div>
                      </td>

                      {/* Cantidad */}
                      <td className="py-3.5 px-3 text-center font-bold text-tinta tabular-nums">
                        {loan.cantidad}
                      </td>

                      {/* Fecha Préstamo */}
                      <td className="py-3.5 px-3 text-acero font-medium">
                        {shortDate(loan.fechaPrestamo, true)}
                      </td>

                      {/* Fecha Compromiso */}
                      <td className="py-3.5 px-3">
                        <div className="font-medium text-tinta">
                          {loan.compromiso ? shortDate(loan.compromiso) : shortDate(loan.due.target)}
                        </div>
                        {loan.due.automatic && (
                          <span className="text-[10px] text-acero/80 italic">
                            (Auto: +7 días)
                          </span>
                        )}
                      </td>

                      {/* Días de Atraso / Alerta visual */}
                      <td className="py-3.5 px-3">
                        {isDevuelto ? (
                          <Badge tone="green" dot>
                            Devuelto ({shortDate(loan.fechaDevolucion || loan.fechaPrestamo)})
                          </Badge>
                        ) : loan.isOverdue ? (
                          <div className="flex items-center gap-1.5">
                            <Badge tone="red" dot className="font-bold">
                              Atrasado {loan.daysOverdue} {loan.daysOverdue === 1 ? 'día' : 'días'}
                            </Badge>
                          </div>
                        ) : loan.due.diff === 0 ? (
                          <Badge tone="amber" dot>
                            Vence hoy
                          </Badge>
                        ) : loan.due.diff === 1 ? (
                          <Badge tone="amber">
                            Vence mañana
                          </Badge>
                        ) : (
                          <Badge tone="neutral">
                            En plazo ({loan.due.diff} días restantes)
                          </Badge>
                        )}
                      </td>

                      {/* Repartidor */}
                      <td className="py-3.5 px-3 text-xs text-acero">
                        {loan.repartidor || 'Luis Chávez'}
                      </td>

                      {/* Botón Devolución */}
                      <td className="py-3.5 px-4 text-center">
                        {isDevuelto ? (
                          <span className="inline-flex items-center gap-1 text-xs text-pino font-semibold">
                            <CheckCircle2 className="h-4 w-4" />
                            Completado
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setReturningLoan(loan)
                              setProductoDevuelto(loan.productoId)
                            }}
                            className="inline-flex items-center gap-1.5 rounded-[3px] border border-pino/30 bg-pino-soft px-3 py-1.5 text-xs font-semibold text-pino hover:bg-pino hover:text-white transition-colors"
                          >
                            <PackageCheck className="h-3.5 w-3.5" />
                            Registrar Devolución
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Confirmación de Devolución */}
      {returningLoan && (
        <Modal
          open={Boolean(returningLoan)}
          onClose={() => setReturningLoan(null)}
          title="Confirmar Devolución de Balón"
          description="Al confirmar, el balón ingresará al almacén como VACÍO y se cancelará el préstamo activo."
          size="sm"
        >
          <div className="p-4 sm:p-5 space-y-4">
            <div className="rounded-[3px] border border-linea bg-neblina/40 p-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-acero">Cliente:</span>
                <span className="font-semibold text-tinta">{returningLoan.cliente}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-acero">Producto:</span>
                <span className="font-semibold text-tinta">
                  {returningLoan.product?.nombre || 'Balón de Gas'} ({returningLoan.cantidad} unid.)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-acero">Fecha de préstamo:</span>
                <span className="text-tinta">{shortDate(returningLoan.fechaPrestamo)}</span>
              </div>
            </div>

            <label className="block">
              <span className="field-label text-xs">Balón vacío que devuelve (RN-16)</span>
              <select
                value={productoDevuelto}
                onChange={(event) => setProductoDevuelto(event.target.value)}
                className="field-control !h-11 text-xs"
              >
                {activeProducts
                  .filter((product) => product.tamano === returningLoan.tamano)
                  .map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.nombre} — {product.marca} ({product.tamano})
                    </option>
                  ))}
              </select>
              <span className="mt-1 block text-[11px] leading-snug text-acero">
                Puede ser de otra marca siempre que sea del mismo tamaño ({returningLoan.tamano || 'sin tamaño registrado'}).
              </span>
            </label>

            <div className="rounded-[3px] bg-pino-soft/60 p-3 text-xs text-pino flex items-start gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                <strong>Efecto en inventario:</strong> Se generará un movimiento de tipo{' '}
                <code>DEVOLUCION</code> que sumará <strong>+{returningLoan.cantidad} balones vacíos</strong> al
                producto seleccionado.
              </span>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-linea">
              <button
                type="button"
                onClick={() => setReturningLoan(null)}
                className="btn-secondary text-sm"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmReturn}
                disabled={submitting}
                className="btn-primary text-sm !bg-pino hover:!bg-pino/90 disabled:opacity-50"
              >
                Confirmar Devolución
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
