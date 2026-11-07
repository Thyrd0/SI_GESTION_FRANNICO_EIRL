import { ArrowLeftRight, CalendarDays, PackageCheck, Route, Ticket, Warehouse } from 'lucide-react'
import { Brand } from './Brand'
import { initials } from '../lib/format'
import { longDate, startOfToday } from '../lib/dates'

const NAV = [
  { view: 'ruta', label: 'Mi ruta de hoy', short: 'Ruta', icon: Route, group: 'Campo' },
  { view: 'prestamo', label: 'Registrar préstamo', short: 'Préstamo', icon: ArrowLeftRight, group: 'Campo' },
  { view: 'inventario', label: 'Panel de inventario', short: 'Almacén', icon: Warehouse, group: 'Oficina' },
  { view: 'gestion-prestamos', label: 'Gestión de préstamos', short: 'Auditoría', icon: PackageCheck, group: 'Oficina' },
  { view: 'fise', label: 'Bandeja de vales FISE', short: 'Vales', icon: Ticket, group: 'Oficina' },
]

const USER_BY_VIEW = {
  ruta: { name: 'Luis Chávez', role: 'Repartidor' },
  prestamo: { name: 'Luis Chávez', role: 'Repartidor' },
  inventario: { name: 'Marco Ruiz', role: 'Encargado de almacén' },
  'gestion-prestamos': { name: 'Ángel FranNico', role: 'Dueño' },
  fise: { name: 'Ángel FranNico', role: 'Dueño' },
}

function NavItem({ item, active, onNavigate }) {
  const Icon = item.icon
  return (
    <button
      type="button"
      onClick={() => onNavigate(item.view)}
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

export function AppShell({ currentView, onNavigate, children }) {
  const user = USER_BY_VIEW[currentView] ?? USER_BY_VIEW.ruta
  const fieldItems = NAV.filter((item) => item.group === 'Campo')
  const officeItems = NAV.filter((item) => item.group === 'Oficina')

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
          <p className="px-3 pb-2 pt-2 text-xs font-semibold text-acero">Campo</p>
          <div className="space-y-1">
            {fieldItems.map((item) => (
              <NavItem
                key={item.view}
                item={item}
                active={currentView === item.view}
                onNavigate={onNavigate}
              />
            ))}
          </div>

          <p className="px-3 pb-2 pt-7 text-xs font-semibold text-acero">Oficina</p>
          <div className="space-y-1">
            {officeItems.map((item) => (
              <NavItem
                key={item.view}
                item={item}
                active={currentView === item.view}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        </nav>

        <div className="border-t border-linea p-4">
          <div className="flex items-center gap-3 rounded-[3px] border border-linea bg-hueso px-3 py-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tinta text-xs font-bold text-hueso">
              {initials(user.name)}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-tight text-tinta">{user.name}</p>
              <p className="mt-1 truncate text-[11px] leading-none text-acero">{user.role}</p>
            </div>
          </div>
          <p className="mt-3 px-1 text-[10px] leading-relaxed text-acero">Prototipo con datos de ejemplo</p>
        </div>
      </aside>

      <div className="lg:pl-[272px]">
        <header className="sticky top-0 z-30 border-b border-linea bg-hueso/95 backdrop-blur lg:hidden">
          <div className="flex h-16 items-center justify-between gap-3 px-4">
            <Brand compact />
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="min-w-0 text-right">
                <p className="truncate text-xs font-semibold leading-tight text-tinta">{user.name}</p>
                <p className="mt-0.5 truncate text-[10px] leading-none text-acero">{user.role}</p>
              </div>
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-linea bg-papel text-[11px] font-bold text-tinta">
                {initials(user.name)}
              </span>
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

      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-linea bg-papel/95 backdrop-blur lg:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Navegación principal"
      >
        <div className="grid grid-cols-5">
          {NAV.map((item) => {
            const Icon = item.icon
            const active = currentView === item.view
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => onNavigate(item.view)}
                aria-current={active ? 'page' : undefined}
                className={`relative flex min-h-[66px] flex-col items-center justify-center gap-1.5 text-[11px] font-semibold transition-colors ${
                  active ? 'text-tinta' : 'text-acero'
                }`}
              >
                {active ? <span className="absolute top-0 h-[2px] w-8 bg-flame" aria-hidden="true" /> : null}
                <Icon className={`h-[21px] w-[21px] ${active ? 'text-flame' : 'text-acero'}`} />
                <span>{item.short}</span>
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
