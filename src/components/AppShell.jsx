import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowLeftRight,
  Banknote,
  Boxes,
  CalendarDays,
  ClipboardList,
  FileBarChart,
  HandCoins,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  PackageCheck,
  Route,
  Tags,
  Ticket,
  UserCog,
  Users,
  Warehouse,
} from 'lucide-react'
import { Brand } from './Brand'
import { useAuth } from '../context/AuthContext'
import { initials } from '../lib/format'
import { longDate, startOfToday } from '../lib/dates'
import { ROLES, ROLE_LABELS } from '../lib/roles'

const NAV = [
  {
    path: '/dashboard',
    view: 'dashboard',
    label: 'Dashboard',
    short: 'Panel',
    icon: LayoutDashboard,
    group: 'General',
    roles: [ROLES.ADMIN],
  },
  {
    path: '/reportes',
    view: 'reportes',
    label: 'Reportes',
    short: 'Reportes',
    icon: FileBarChart,
    group: 'General',
    roles: [ROLES.ADMIN],
  },
  {
    path: '/cierres-caja',
    view: 'cierres-caja',
    label: 'Cierre de caja',
    short: 'Caja',
    icon: Banknote,
    group: 'General',
    roles: [ROLES.ADMIN],
  },
  {
    path: '/ruta',
    view: 'ruta',
    label: 'Mi ruta de hoy',
    short: 'Ruta',
    icon: Route,
    group: 'Campo',
    roles: [ROLES.ADMIN, ROLES.REPARTIDOR],
  },
  {
    path: '/ventas',
    view: 'ventas',
    label: 'Ventas y cobros',
    short: 'Cobros',
    icon: HandCoins,
    group: 'Campo',
    roles: [ROLES.ADMIN, ROLES.REPARTIDOR],
  },
  {
    path: '/pedidos',
    view: 'pedidos',
    label: 'Pedidos y asignación',
    short: 'Pedidos',
    icon: ClipboardList,
    group: 'Oficina',
    roles: [ROLES.ADMIN, ROLES.SECRETARIA],
  },
  {
    path: '/prestamos',
    view: 'prestamo',
    label: 'Registrar préstamo',
    short: 'Préstamo',
    icon: ArrowLeftRight,
    group: 'Campo',
    roles: [ROLES.ADMIN, ROLES.REPARTIDOR],
  },
  {
    path: '/inventario',
    view: 'inventario',
    label: 'Panel de inventario',
    short: 'Almacén',
    icon: Warehouse,
    group: 'Oficina',
    roles: [ROLES.ADMIN, ROLES.ALMACEN, ROLES.CHOFER],
  },
  {
    path: '/clientes',
    view: 'clientes',
    label: 'Clientes',
    short: 'Clientes',
    icon: Users,
    group: 'Oficina',
    roles: [ROLES.ADMIN, ROLES.ALMACEN],
  },
  {
    path: '/productos',
    view: 'productos',
    label: 'Maestro de productos',
    short: 'Productos',
    icon: Tags,
    group: 'Oficina',
    roles: [ROLES.ADMIN, ROLES.ALMACEN],
  },
  {
    path: '/usuarios',
    view: 'usuarios',
    label: 'Usuarios y roles',
    short: 'Usuarios',
    icon: UserCog,
    group: 'Oficina',
    roles: [ROLES.ADMIN],
  },
  {
    path: '/prestamos/gestion',
    view: 'gestion-prestamos',
    label: 'Gestión de préstamos',
    short: 'Auditoría',
    icon: PackageCheck,
    group: 'Oficina',
    roles: [ROLES.ADMIN, ROLES.REPARTIDOR],
  },
  {
    path: '/fise',
    view: 'fise',
    label: 'Bandeja de vales FISE',
    short: 'Vales',
    icon: Ticket,
    group: 'Oficina',
    roles: [ROLES.ADMIN],
  },
  {
    path: '/carga-inicial',
    view: 'carga-inicial',
    label: 'Carga inicial',
    short: 'Carga',
    icon: Boxes,
    group: 'Oficina',
    roles: [ROLES.ADMIN],
  },
]

function NavItem({ item, active, onSelect }) {
  const Icon = item.icon
  return (
    <button
      type="button"
      onClick={() => onSelect(item.path)}
      aria-current={active ? 'page' : undefined}
      className={`group relative flex w-full items-center gap-3 rounded-[3px] px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
        active ? 'bg-tinta text-hueso' : 'text-acero hover:bg-neblina/70 hover:text-tinta'
      }`}
    >
      {active ? <span className="absolute bottom-2 left-0 top-2 w-[2px] bg-flame" aria-hidden="true" /> : null}
      <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-white' : 'text-acero group-hover:text-tinta'}`} />
      <span>{item.label}</span>
    </button>
  )
}

export function AppShell({ children }) {
  const { user, role, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [moreOpen, setMoreOpen] = useState(false)

  const allowedItems = NAV.filter((item) => !item.roles || item.roles.includes(role))
  const activePath = allowedItems.find((item) => item.path === location.pathname)?.path
  const userName = user?.nombre_completo || user?.username || 'Usuario'
  const roleLabel = user?.rol_display || ROLE_LABELS[role] || 'Sistema'

  const hasExtraItems = allowedItems.length > 5
  const mobileItems = hasExtraItems ? allowedItems.slice(0, 4) : allowedItems.slice(0, 5)
  const extraItems = hasExtraItems ? allowedItems.slice(4) : []

  useEffect(() => {
    setMoreOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!moreOpen) return undefined
    function handleKey(event) {
      if (event.key === 'Escape') setMoreOpen(false)
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [moreOpen])

  function goTo(path) {
    setMoreOpen(false)
    navigate(path)
  }

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  function renderGroup(title, items) {
    if (items.length === 0) return null
    return (
      <>
        <p className="eyebrow px-3 pb-2 pt-2">{title}</p>
        <div className="space-y-1">
          {items.map((item) => (
            <NavItem key={item.path} item={item} active={activePath === item.path} onSelect={goTo} />
          ))}
        </div>
      </>
    )
  }

  return (
    <div className="min-h-dvh bg-hueso">
      <a
        href="#contenido"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-[3px] focus:bg-tinta focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-hueso"
      >
        Saltar al contenido
      </a>

      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[272px] flex-col border-r border-linea bg-papel lg:flex">
        <div className="px-6 pb-5 pt-6">
          <Brand />
          <div className="mt-5 flex items-center gap-2 border-t border-linea pt-4 text-xs text-acero">
            <CalendarDays className="h-4 w-4 text-flame" />
            <span>{longDate(startOfToday())}</span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Navegación principal">
          {['General', 'Campo', 'Oficina']
            .filter((group) => allowedItems.some((item) => item.group === group))
            .map((group, index) => (
              <div key={group} className={index > 0 ? 'pt-4' : undefined}>
                {renderGroup(group, allowedItems.filter((item) => item.group === group))}
              </div>
            ))}
        </nav>

        <div className="border-t border-linea p-4">
          <div className="flex items-center gap-3 rounded-[3px] border border-linea bg-hueso px-3 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tinta text-xs font-bold text-hueso">
              {initials(userName)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-tight text-tinta">{userName}</p>
              <p className="mt-1 truncate text-[11px] leading-none text-acero">{roleLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-[3px] border border-linea px-3 py-2 text-xs font-semibold text-acero hover:bg-neblina hover:text-tinta"
          >
            <LogOut className="h-4 w-4" /> Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="lg:pl-[272px]">
        <header className="sticky top-0 z-30 border-b border-linea bg-hueso/95 backdrop-blur lg:hidden">
          <div className="flex h-16 items-center justify-between gap-3 px-4">
            <Brand compact />
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="min-w-0 text-right">
                <p className="truncate text-xs font-semibold leading-tight text-tinta">{userName}</p>
                <p className="mt-0.5 truncate text-[10px] leading-none text-acero">{roleLabel}</p>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-[3px] border border-linea text-acero"
                aria-label="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main
          id="contenido"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1320px] px-4 pb-28 pt-5 outline-none sm:px-6 lg:px-10 lg:pb-10 lg:pt-8"
        >
          {children}
        </main>
      </div>

      {moreOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" className="absolute inset-0 bg-tinta/40" onClick={() => setMoreOpen(false)} aria-label="Cerrar menú" />
          <div
            className="absolute inset-x-0 bottom-0 rounded-t-[3px] border-t border-linea bg-papel p-4 shadow-none"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 1rem)' }}
            role="dialog"
            aria-label="Más opciones de navegación"
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-linea" aria-hidden="true" />
            <p className="eyebrow px-1 pb-2">Más opciones</p>
            <div className="space-y-1">
              {extraItems.map((item) => (
                <NavItem key={item.path} item={item} active={activePath === item.path} onSelect={goTo} />
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-linea bg-papel/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Navegación principal"
      >
        <div className="grid" style={{ gridTemplateColumns: `repeat(${mobileItems.length + (extraItems.length ? 1 : 0)}, minmax(0, 1fr))` }}>
          {mobileItems.map((item) => {
            const Icon = item.icon
            const active = activePath === item.path
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => goTo(item.path)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[66px] flex-col items-center justify-center gap-1.5 px-1 text-[11px] font-semibold transition-colors ${
                  active ? 'text-tinta' : 'text-acero'
                }`}
              >
                {active ? <span className="absolute top-0 h-[2px] w-8 bg-flame" aria-hidden="true" /> : null}
                <Icon className={`h-[21px] w-[21px] ${active ? 'text-flame' : 'text-acero'}`} />
                <span className="max-w-full truncate">{item.short}</span>
              </button>
            )
          })}
          {extraItems.length ? (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              className="relative flex min-h-[66px] flex-col items-center justify-center gap-1.5 px-1 text-[11px] font-semibold text-acero"
            >
              <MoreHorizontal className="h-[21px] w-[21px] text-acero" />
              <span>Más</span>
            </button>
          ) : null}
        </div>
      </nav>
    </div>
  )
}
