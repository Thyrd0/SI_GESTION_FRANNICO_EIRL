import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const HOME_BY_ROLE = {
  ADMIN: '/ruta',
  REPARTIDOR: '/ruta',
  ALMACEN: '/inventario',
}

function LoadingSession() {
  return (
    <div className="grid min-h-dvh place-items-center bg-hueso px-4 text-center">
      <div>
        <p className="font-display text-2xl font-bold tracking-[-0.02em] text-tinta">FranNico GLP</p>
        <p className="mt-2 text-sm text-acero">Verificando la sesión…</p>
      </div>
    </div>
  )
}

export function ProtectedRoute({ children, roles }) {
  const { status, role } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <LoadingSession />
  if (status === 'anonymous') return <Navigate to="/login" replace state={{ from: location }} />
  if (roles && !roles.includes(role)) return <Navigate to={HOME_BY_ROLE[role] ?? '/login'} replace />

  return children
}
