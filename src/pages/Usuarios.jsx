import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCopy,
  KeyRound,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserX,
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { Tabs } from '../components/Tabs'
import { apiMessage, rows } from '../api/client'
import {
  activarUsuario,
  createUsuario,
  desactivarUsuario,
  fetchPermisos,
  listAuditoria,
  listUsuarios,
  restablecerPassword,
  updateUsuario,
} from '../api/usuarios'
import { useAuth } from '../context/AuthContext'
import { shortDate } from '../lib/dates'
import { initials } from '../lib/format'
import { ROLE_LABELS, ROLES } from '../lib/roles'

const ROLE_OPTIONS = Object.values(ROLES).map((value) => ({ value, label: ROLE_LABELS[value] }))

const ROLE_TONES = {
  [ROLES.ADMIN]: 'dark',
  [ROLES.REPARTIDOR]: 'blue',
  [ROLES.ALMACEN]: 'amber',
  [ROLES.CHOFER]: 'green',
  [ROLES.SECRETARIA]: 'neutral',
}

const EMPTY_FORM = {
  username: '',
  first_name: '',
  last_name: '',
  email: '',
  telefono: '',
  rol: ROLES.REPARTIDOR,
  password: '',
}

const TABS = [
  { id: 'usuarios', label: 'Usuarios' },
  { id: 'permisos', label: 'Permisos por rol' },
  { id: 'auditoria', label: 'Bitácora' },
]

const ACCION_OPTIONS = [
  { value: '', label: 'Todas las acciones' },
  { value: 'CREAR_USUARIO', label: 'Usuario creado' },
  { value: 'EDITAR_USUARIO', label: 'Datos actualizados' },
  { value: 'CAMBIAR_ROL', label: 'Rol asignado' },
  { value: 'ACTIVAR_USUARIO', label: 'Usuario activado' },
  { value: 'DESACTIVAR_USUARIO', label: 'Usuario desactivado' },
  { value: 'RESTABLECER_PASSWORD', label: 'Credenciales restablecidas' },
  { value: 'CAMBIAR_PASSWORD', label: 'Contraseña propia actualizada' },
]

const ACCION_TONES = {
  CREAR_USUARIO: 'green',
  EDITAR_USUARIO: 'blue',
  CAMBIAR_ROL: 'amber',
  ACTIVAR_USUARIO: 'green',
  DESACTIVAR_USUARIO: 'red',
  RESTABLECER_PASSWORD: 'amber',
  CAMBIAR_PASSWORD: 'blue',
}

const AUDIT_PAGE_SIZE = 50

function dateTimeLabel(value) {
  if (!value) return '—'
  // El backend envía ISO-8601 (…T…-05:00) en auditoría y "… …" en last_login.
  // Se toma la fecha/hora tal como la registró el servidor para no desplazarla.
  const [date, time = ''] = String(value).split(/[T ]/)
  if (!date) return '—'
  return time ? `${shortDate(date)} · ${time.slice(0, 5)}` : shortDate(date)
}

function lastAccessLabel(value) {
  return value ? dateTimeLabel(value) : 'Nunca'
}

function ActionBadge({ accion, accionDisplay }) {
  return (
    <Badge tone={ACCION_TONES[accion] || 'neutral'}>{accionDisplay || accion}</Badge>
  )
}

export function Usuarios() {
  const { user: sessionUser } = useAuth()
  const [tab, setTab] = useState('usuarios')

  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [query, setQuery] = useState('')
  const [rolFiltro, setRolFiltro] = useState('')
  const [estadoFiltro, setEstadoFiltro] = useState('')

  const [form, setForm] = useState(EMPTY_FORM)
  const [creating, setCreating] = useState(false)
  const [editing, setEditing] = useState(null)
  const [saving, setSaving] = useState(false)

  const [resetTarget, setResetTarget] = useState(null)
  const [resetResult, setResetResult] = useState(null)
  const [resetting, setResetting] = useState(false)
  const [copied, setCopied] = useState(false)

  const [statusTarget, setStatusTarget] = useState(null)
  const [statusSaving, setStatusSaving] = useState(false)

  const [permisos, setPermisos] = useState(null)
  const [permisosLoading, setPermisosLoading] = useState(false)
  const [permisosAttempted, setPermisosAttempted] = useState(false)

  const [audit, setAudit] = useState([])
  const [auditLoading, setAuditLoading] = useState(false)
  const [auditPage, setAuditPage] = useState(1)
  const [auditCount, setAuditCount] = useState(0)
  const [auditAccion, setAuditAccion] = useState('')

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await listUsuarios({
        q: query,
        rol: rolFiltro,
        activo: estadoFiltro,
        page_size: 200,
      })
      setUsers(rows(data))
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cargar la lista de usuarios.'))
    } finally {
      setLoading(false)
    }
  }, [query, rolFiltro, estadoFiltro])

  useEffect(() => {
    const timer = window.setTimeout(loadUsers, 250)
    return () => window.clearTimeout(timer)
  }, [loadUsers])

  const loadPermisos = useCallback(async () => {
    setPermisosAttempted(true)
    setPermisosLoading(true)
    setError('')
    try {
      const { data } = await fetchPermisos()
      setPermisos(data)
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cargar la matriz de permisos.'))
    } finally {
      setPermisosLoading(false)
    }
  }, [])

  useEffect(() => {
    if (tab === 'permisos' && !permisos && !permisosAttempted) loadPermisos()
  }, [tab, permisos, permisosAttempted, loadPermisos])

  const loadAudit = useCallback(async () => {
    setAuditLoading(true)
    setError('')
    try {
      const { data } = await listAuditoria({ accion: auditAccion, page: auditPage })
      setAudit(rows(data))
      setAuditCount(Number(data.count ?? rows(data).length))
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cargar la bitácora.'))
    } finally {
      setAuditLoading(false)
    }
  }, [auditAccion, auditPage])

  useEffect(() => {
    if (tab === 'auditoria') loadAudit()
  }, [tab, loadAudit])

  const stats = useMemo(
    () => ({
      total: users.length,
      activos: users.filter((item) => item.is_active).length,
      pendientes: users.filter((item) => item.debe_cambiar_password).length,
    }),
    [users],
  )

  const tabItems = TABS.map((item) => ({
    ...item,
    count:
      item.id === 'usuarios'
        ? users.length
        : item.id === 'auditoria' && auditCount
          ? auditCount
          : undefined,
  }))

  function openCreate() {
    setError('')
    setNotice('')
    setEditing(null)
    setCreating(true)
    setForm(EMPTY_FORM)
  }

  function openEdit(user) {
    setError('')
    setNotice('')
    setCreating(false)
    setEditing(user)
    setForm({
      username: user.username,
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      email: user.email || '',
      telefono: user.telefono || '',
      rol: user.rol,
      password: '',
    })
  }

  function closeForm() {
    setCreating(false)
    setEditing(null)
    setForm(EMPTY_FORM)
  }

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (editing) {
        await updateUsuario(editing.id, {
          first_name: form.first_name,
          last_name: form.last_name,
          email: form.email,
          telefono: form.telefono,
          rol: form.rol,
        })
        setNotice(`Usuario ${editing.username} actualizado.`)
      } else {
        await createUsuario(form)
        setNotice(
          `Usuario ${form.username} creado. Debe cambiar la contraseña en su primer inicio de sesión.`,
        )
      }
      closeForm()
      await loadUsers()
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo guardar el usuario.'))
    } finally {
      setSaving(false)
    }
  }

  function openReset(user) {
    setError('')
    setNotice('')
    setResetTarget(user)
    setResetResult(null)
    setCopied(false)
  }

  function closeReset() {
    setResetTarget(null)
    setResetResult(null)
    setCopied(false)
  }

  async function confirmReset() {
    if (!resetTarget) return
    setResetting(true)
    setError('')
    try {
      const { data } = await restablecerPassword(resetTarget.id)
      setResetResult({ password: data.password_temporal, usuario: resetTarget })
      setNotice(`Credenciales de ${resetTarget.username} restablecidas.`)
      await loadUsers()
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo restablecer la contraseña.'))
    } finally {
      setResetting(false)
    }
  }

  async function copyPassword() {
    if (!resetResult?.password) return
    try {
      await navigator.clipboard.writeText(resetResult.password)
      setCopied(true)
    } catch {
      setError('No se pudo copiar automáticamente. Selecciona la contraseña y cópiala manualmente.')
    }
  }

  function openStatus(user) {
    setError('')
    setNotice('')
    setStatusTarget(user)
  }

  async function confirmStatus() {
    if (!statusTarget) return
    setStatusSaving(true)
    setError('')
    try {
      if (statusTarget.is_active) await desactivarUsuario(statusTarget.id)
      else await activarUsuario(statusTarget.id)
      setNotice(
        statusTarget.is_active
          ? `Usuario ${statusTarget.username} desactivado.`
          : `Usuario ${statusTarget.username} activado.`,
      )
      setStatusTarget(null)
      await loadUsers()
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cambiar el estado del usuario.'))
    } finally {
      setStatusSaving(false)
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <header className="flex flex-col gap-6 border-b border-linea pb-6 xl:flex-row xl:items-end xl:justify-between">
        <div>
          <p className="eyebrow">Seguridad / FranNico GLP</p>
          <h1 className="mt-1 font-display text-[34px] font-bold leading-[0.95] tracking-[-0.045em] text-tinta sm:text-5xl">
            Usuarios y roles
          </h1>
          <p className="mt-3 max-w-[64ch] text-sm leading-relaxed text-acero">
            Altas, bajas y asignación de roles del personal. Las cuentas no se eliminan: se
            desactivan para conservar la trazabilidad de ventas, préstamos y cierres.
          </p>
        </div>

        <div className="grid w-full grid-cols-3 divide-x divide-linea overflow-hidden rounded-[3px] border border-linea bg-papel xl:w-auto">
          <div className="min-w-0 px-4 py-3.5">
            <p className="text-[11px] text-acero">Usuarios</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-tinta">{stats.total}</p>
            <p className="mt-0.5 text-[10px] text-acero">en la lista</p>
          </div>
          <div className="min-w-0 px-4 py-3.5">
            <p className="text-[11px] text-acero">Activos</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-pino">{stats.activos}</p>
            <p className="mt-0.5 text-[10px] text-acero">pueden ingresar</p>
          </div>
          <div className="min-w-0 px-4 py-3.5">
            <p className="text-[11px] text-acero">Cambio pendiente</p>
            <p className="mt-1 font-display text-2xl font-bold tabular-nums text-brass">{stats.pendientes}</p>
            <p className="mt-0.5 text-[10px] text-acero">contraseña temporal</p>
          </div>
        </div>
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

      <section aria-labelledby="seguridad-tabs">
        <h2 id="seguridad-tabs" className="sr-only">
          Administración de usuarios y roles
        </h2>
        <div className="flex flex-col gap-3 border-b border-linea pb-3">
          <Tabs
            idPrefix="seguridad"
            items={tabItems}
            value={tab}
            onChange={setTab}
            label="Secciones de usuarios y roles"
            className="flex gap-1 overflow-x-auto"
          />
        </div>

        <div
          id="seguridad-panel"
          role="tabpanel"
          aria-labelledby={`seguridad-tab-${tab}`}
          className="outline-none"
        >
          {tab === 'usuarios' ? (
            <section className="mt-4 overflow-hidden rounded-[3px] border border-linea bg-papel">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
                <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
                    <input
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Buscar nombre, usuario o teléfono"
                      className="field-control h-11 pl-9"
                      aria-label="Buscar usuarios"
                    />
                  </div>
                  <select
                    value={rolFiltro}
                    onChange={(event) => setRolFiltro(event.target.value)}
                    className="h-11 rounded-[3px] border border-linea bg-white px-3 text-sm"
                    aria-label="Filtrar por rol"
                  >
                    <option value="">Todos los roles</option>
                    {ROLE_OPTIONS.map((role) => (
                      <option key={role.value} value={role.value}>
                        {role.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={estadoFiltro}
                    onChange={(event) => setEstadoFiltro(event.target.value)}
                    className="h-11 rounded-[3px] border border-linea bg-white px-3 text-sm"
                    aria-label="Filtrar por estado"
                  >
                    <option value="">Todos los estados</option>
                    <option value="true">Activos</option>
                    <option value="false">Inactivos</option>
                  </select>
                </div>
                <button type="button" onClick={openCreate} className="btn-primary text-sm">
                  <Plus className="h-4 w-4" /> Nuevo usuario
                </button>
              </div>

              {loading ? (
                <p className="px-5 py-10 text-center text-sm text-acero">Cargando usuarios…</p>
              ) : users.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <UserCog className="mx-auto h-8 w-8 text-acero" />
                  <p className="mt-3 font-display text-lg font-bold text-tinta">No se encontraron usuarios</p>
                  <p className="mt-1 text-sm text-acero">Prueba con otro nombre, rol o estado.</p>
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full min-w-[980px] text-left text-sm">
                      <caption className="sr-only">
                        Usuarios registrados, su rol, estado y último acceso
                      </caption>
                      <thead className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                        <tr>
                          <th className="px-4 py-3 sm:px-5">Usuario</th>
                          <th className="px-4 py-3">Rol</th>
                          <th className="px-4 py-3">Contacto</th>
                          <th className="px-4 py-3">Estado</th>
                          <th className="px-4 py-3">Último acceso</th>
                          <th className="px-4 py-3 text-right sm:px-5">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-linea">
                        {users.map((user) => (
                          <tr key={user.id} className={user.is_active ? '' : 'bg-neblina/30'}>
                            <td className="px-4 py-3.5 sm:px-5">
                              <div className="flex items-center gap-3">
                                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tinta text-[11px] font-bold text-hueso">
                                  {initials(user.nombre_completo)}
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-tinta">{user.nombre_completo}</p>
                                  <p className="truncate text-xs text-acero">@{user.username}</p>
                                  {user.debe_cambiar_password ? (
                                    <p className="mt-1">
                                      <Badge tone="amber">Cambio pendiente</Badge>
                                    </p>
                                  ) : null}
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge tone={ROLE_TONES[user.rol] || 'neutral'}>
                                {user.rol_display || ROLE_LABELS[user.rol] || user.rol}
                              </Badge>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-acero">
                              <p>{user.telefono || 'Sin teléfono'}</p>
                              <p className="mt-0.5 truncate">{user.email || 'Sin correo'}</p>
                            </td>
                            <td className="px-4 py-3.5">
                              <Badge tone={user.is_active ? 'green' : 'neutral'} dot>
                                {user.is_active ? 'Activo' : 'Inactivo'}
                              </Badge>
                            </td>
                            <td className="whitespace-nowrap px-4 py-3.5 text-xs text-acero">
                              {lastAccessLabel(user.last_login)}
                            </td>
                            <td className="px-4 py-3.5 sm:px-5">
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  className="btn-quiet min-h-11 px-2 text-xs"
                                  onClick={() => openEdit(user)}
                                >
                                  <Pencil className="h-3.5 w-3.5" /> Editar
                                </button>
                                <button
                                  type="button"
                                  className="btn-quiet min-h-11 px-2 text-xs"
                                  onClick={() => openReset(user)}
                                >
                                  <KeyRound className="h-3.5 w-3.5" /> Restablecer
                                </button>
                                {user.id === sessionUser?.id ? (
                                  <span className="inline-flex min-h-11 items-center px-2 text-xs text-acero">
                                    Tu cuenta
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    className={`btn-quiet min-h-11 px-2 text-xs ${
                                      user.is_active ? 'text-flame hover:text-flame-dark' : 'text-pino'
                                    }`}
                                    onClick={() => openStatus(user)}
                                  >
                                    {user.is_active ? (
                                      <UserX className="h-3.5 w-3.5" />
                                    ) : (
                                      <UserCheck className="h-3.5 w-3.5" />
                                    )}
                                    {user.is_active ? 'Desactivar' : 'Activar'}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-3 p-3 lg:hidden">
                    {users.map((user) => (
                      <article
                        key={user.id}
                        className={`overflow-hidden rounded-[3px] border border-linea bg-papel ${
                          user.is_active ? '' : 'opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 border-b border-linea px-4 py-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tinta text-[11px] font-bold text-hueso">
                              {initials(user.nombre_completo)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-tinta">{user.nombre_completo}</p>
                              <p className="truncate text-xs text-acero">@{user.username}</p>
                            </div>
                          </div>
                          <Badge tone={user.is_active ? 'green' : 'neutral'} dot>
                            {user.is_active ? 'Activo' : 'Inactivo'}
                          </Badge>
                        </div>
                        <div className="space-y-3 px-4 py-3.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={ROLE_TONES[user.rol] || 'neutral'}>
                              {user.rol_display || ROLE_LABELS[user.rol] || user.rol}
                            </Badge>
                            {user.debe_cambiar_password ? (
                              <Badge tone="amber">Cambio pendiente</Badge>
                            ) : null}
                          </div>
                          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
                            <div>
                              <dt className="text-acero">Teléfono</dt>
                              <dd className="mt-0.5 font-medium text-tinta">{user.telefono || '—'}</dd>
                            </div>
                            <div>
                              <dt className="text-acero">Último acceso</dt>
                              <dd className="mt-0.5 font-medium text-tinta">{lastAccessLabel(user.last_login)}</dd>
                            </div>
                            <div className="col-span-2">
                              <dt className="text-acero">Correo</dt>
                              <dd className="mt-0.5 truncate font-medium text-tinta">{user.email || '—'}</dd>
                            </div>
                          </dl>
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              className="btn-secondary min-h-11 px-2 text-xs"
                              onClick={() => openEdit(user)}
                            >
                              <Pencil className="h-3.5 w-3.5" /> Editar
                            </button>
                            <button
                              type="button"
                              className="btn-secondary min-h-11 px-2 text-xs"
                              onClick={() => openReset(user)}
                            >
                              <KeyRound className="h-3.5 w-3.5" /> Clave
                            </button>
                          </div>
                          {user.id === sessionUser?.id ? (
                            <p className="rounded-[3px] border border-linea px-3 py-2 text-center text-[11px] text-acero">
                              Tu cuenta: no puedes desactivarla.
                            </p>
                          ) : (
                            <button
                              type="button"
                              className={`btn-secondary min-h-11 w-full px-2 text-xs ${
                                user.is_active ? 'text-flame' : 'text-pino'
                              }`}
                              onClick={() => openStatus(user)}
                            >
                              {user.is_active ? (
                                <UserX className="h-3.5 w-3.5" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5" />
                              )}
                              {user.is_active ? 'Desactivar usuario' : 'Activar usuario'}
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </section>
          ) : null}

          {tab === 'permisos' ? (
            <section className="mt-4 overflow-hidden rounded-[3px] border border-linea bg-papel">
              <div className="border-b border-linea px-4 py-4 sm:px-5">
                <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">
                  Matriz de permisos por rol
                </h2>
                <p className="mt-1 max-w-[70ch] text-xs leading-relaxed text-acero">
                  Se calcula desde las mismas reglas de permisos del backend. Si una acción cambia
                  de rol en la API, esta tabla lo refleja al recargar.
                </p>
              </div>

              {permisosLoading ? (
                <p className="px-5 py-10 text-center text-sm text-acero">Cargando permisos…</p>
              ) : !permisos ? (
                <div className="px-5 py-10 text-center">
                  <p className="text-sm text-acero">No se pudo cargar la matriz.</p>
                  <button
                    type="button"
                    className="btn-secondary mt-3 min-h-11 text-xs"
                    onClick={() => setPermisosAttempted(false)}
                  >
                    Reintentar
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[860px] text-left text-sm">
                    <caption className="sr-only">Permisos permitidos por rol para cada acción</caption>
                    <thead className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                      <tr>
                        <th className="px-4 py-3 sm:px-5">Acción</th>
                        {permisos.roles.map((role) => (
                          <th key={role.value} className="px-3 py-3 text-center">
                            {role.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-linea">
                      {permisos.acciones.map((item) => (
                        <tr key={item.clave} className="hover:bg-hueso/70">
                          <th scope="row" className="px-4 py-3.5 text-left font-normal sm:px-5">
                            <p className="font-semibold text-tinta">{item.accion}</p>
                            <p className="mt-0.5 text-xs leading-relaxed text-acero">{item.detalle}</p>
                          </th>
                          {permisos.roles.map((role) => {
                            const allowed = item.roles.includes(role.value)
                            return (
                              <td key={role.value} className="px-3 py-3.5 text-center">
                                {allowed ? (
                                  <Check className="mx-auto h-4 w-4 text-pino" aria-hidden="true" />
                                ) : (
                                  <span className="text-linea" aria-hidden="true">
                                    —
                                  </span>
                                )}
                                <span className="sr-only">
                                  {allowed ? 'Permitido' : 'No permitido'} para {role.label}
                                </span>
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="flex gap-3 border-t border-linea bg-hueso px-4 py-3 text-xs text-acero sm:px-5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-lpg" />
                <p className="leading-relaxed">
                  El repartidor solo ve sus propios préstamos y ventas; el dueño concentra la
                  conciliación de vales FISE, cierres, reportes y la administración de usuarios.
                </p>
              </div>
            </section>
          ) : null}

          {tab === 'auditoria' ? (
            <section className="mt-4 overflow-hidden rounded-[3px] border border-linea bg-papel">
              <div className="flex flex-col gap-3 border-b border-linea px-4 py-3 sm:flex-row sm:items-end sm:justify-between sm:px-5">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-[-0.02em] text-tinta">Bitácora de cambios</h2>
                  <p className="mt-0.5 text-xs text-acero">
                    Quién creó, editó, activó o restableció credenciales, con fecha y detalle.
                  </p>
                </div>
                <select
                  value={auditAccion}
                  onChange={(event) => {
                    setAuditPage(1)
                    setAuditAccion(event.target.value)
                  }}
                  className="h-11 rounded-[3px] border border-linea bg-white px-3 text-sm"
                  aria-label="Filtrar bitácora por acción"
                >
                  {ACCION_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              {auditLoading ? (
                <p className="px-5 py-10 text-center text-sm text-acero">Cargando bitácora…</p>
              ) : audit.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <ShieldCheck className="mx-auto h-8 w-8 text-acero" />
                  <p className="mt-3 font-display text-lg font-bold text-tinta">Sin registros</p>
                  <p className="mt-1 text-sm text-acero">
                    Aún no hay cambios administrativos para este filtro.
                  </p>
                </div>
              ) : (
                <>
                  <div className="hidden overflow-x-auto lg:block">
                    <table className="w-full min-w-[940px] text-left text-sm">
                      <caption className="sr-only">Bitácora de administración de usuarios</caption>
                      <thead className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                        <tr>
                          <th className="px-4 py-3 sm:px-5">Fecha</th>
                          <th className="px-4 py-3">Acción</th>
                          <th className="px-4 py-3">Responsable</th>
                          <th className="px-4 py-3">Usuario afectado</th>
                          <th className="px-4 py-3 sm:px-5">Detalle</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-linea">
                        {audit.map((item) => (
                          <tr key={item.id} className="hover:bg-hueso/70">
                            <td className="whitespace-nowrap px-4 py-3.5 text-xs text-acero sm:px-5">
                              {dateTimeLabel(item.fecha_hora)}
                            </td>
                            <td className="px-4 py-3.5">
                              <ActionBadge accion={item.accion} accionDisplay={item.accion_display} />
                            </td>
                            <td className="px-4 py-3.5 text-sm text-tinta">{item.usuario_nombre}</td>
                            <td className="px-4 py-3.5">
                              <p className="text-sm font-semibold text-tinta">{item.objetivo_nombre}</p>
                              <p className="text-xs text-acero">@{item.objetivo_username || '—'}</p>
                            </td>
                            <td className="px-4 py-3.5 text-xs leading-relaxed text-acero sm:px-5">
                              {item.detalle || '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="space-y-3 p-3 lg:hidden">
                    {audit.map((item) => (
                      <article key={item.id} className="overflow-hidden rounded-[3px] border border-linea bg-papel">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-linea px-4 py-2.5">
                          <span className="text-xs text-acero">{dateTimeLabel(item.fecha_hora)}</span>
                          <ActionBadge accion={item.accion} accionDisplay={item.accion_display} />
                        </div>
                        <div className="space-y-2 px-4 py-3.5">
                          <p className="text-sm text-tinta">
                            <span className="font-semibold">{item.usuario_nombre}</span> sobre{' '}
                            <span className="font-semibold">{item.objetivo_nombre}</span>
                          </p>
                          <p className="text-xs leading-relaxed text-acero">{item.detalle || '—'}</p>
                        </div>
                      </article>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-linea px-4 py-3 sm:px-5">
                    <p className="text-xs text-acero">
                      {auditCount} registro(s) · página {auditPage}
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="btn-secondary min-h-11 px-3 text-xs"
                        onClick={() => setAuditPage((page) => Math.max(page - 1, 1))}
                        disabled={auditPage <= 1 || auditLoading}
                      >
                        <ChevronLeft className="h-4 w-4" /> Anterior
                      </button>
                      <button
                        type="button"
                        className="btn-secondary min-h-11 px-3 text-xs"
                        onClick={() => setAuditPage((page) => page + 1)}
                        disabled={auditPage * AUDIT_PAGE_SIZE >= auditCount || auditLoading}
                      >
                        Siguiente <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          ) : null}
        </div>
      </section>

      {creating || editing ? (
        <Modal
          open
          onClose={closeForm}
          title={editing ? 'Editar usuario' : 'Nuevo usuario'}
          description={
            editing
              ? 'Actualiza los datos de contacto y el rol. El nombre de usuario no cambia.'
              : 'La contraseña que definas es temporal: el usuario deberá cambiarla al ingresar.'
          }
          size="md"
        >
          <form onSubmit={save}>
            <div className="space-y-4 p-4 sm:p-5">
              {error ? (
                <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="field-label">Nombres</span>
                  <input
                    required
                    autoFocus
                    className="field-control"
                    value={form.first_name}
                    onChange={(event) => setForm({ ...form, first_name: event.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="field-label">Apellidos</span>
                  <input
                    className="field-control"
                    value={form.last_name}
                    onChange={(event) => setForm({ ...form, last_name: event.target.value })}
                  />
                </label>
              </div>

              <label className="block">
                <span className="field-label">Nombre de usuario</span>
                <input
                  required
                  disabled={Boolean(editing)}
                  autoComplete="off"
                  className="field-control disabled:cursor-not-allowed disabled:bg-neblina disabled:text-acero"
                  value={form.username}
                  onChange={(event) => setForm({ ...form, username: event.target.value })}
                />
                {editing ? (
                  <span className="field-hint">El nombre de usuario identifica la cuenta y no se edita.</span>
                ) : null}
              </label>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="field-label">Correo (opcional)</span>
                  <input
                    type="email"
                    className="field-control"
                    value={form.email}
                    onChange={(event) => setForm({ ...form, email: event.target.value })}
                  />
                </label>
                <label className="block">
                  <span className="field-label">Teléfono (opcional)</span>
                  <input
                    type="tel"
                    className="field-control"
                    value={form.telefono}
                    onChange={(event) => setForm({ ...form, telefono: event.target.value })}
                  />
                </label>
              </div>

              <label className="block">
                <span className="field-label">Rol asignado</span>
                <select
                  className="field-control"
                  value={form.rol}
                  onChange={(event) => setForm({ ...form, rol: event.target.value })}
                >
                  {ROLE_OPTIONS.map((role) => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>
              </label>

              {!editing ? (
                <label className="block">
                  <span className="field-label">Contraseña temporal</span>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="field-control"
                    value={form.password}
                    onChange={(event) => setForm({ ...form, password: event.target.value })}
                  />
                  <span className="field-hint">
                    Mínimo 8 caracteres. Se marcará como pendiente de cambio en el primer acceso.
                  </span>
                </label>
              ) : null}
            </div>

            <div className="flex flex-col-reverse gap-2 border-t border-linea bg-hueso px-4 py-4 sm:flex-row sm:justify-end sm:px-5">
              <button type="button" className="btn-secondary" onClick={closeForm}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={saving}>
                {saving ? 'Guardando…' : editing ? 'Guardar cambios' : 'Crear usuario'}
              </button>
            </div>
          </form>
        </Modal>
      ) : null}

      {resetTarget ? (
        <Modal
          open
          onClose={closeReset}
          title={resetResult ? 'Contraseña temporal generada' : 'Restablecer credenciales'}
          description={
            resetResult
              ? 'Cópiala ahora: no se volverá a mostrar.'
              : `Se generará una nueva contraseña para ${resetTarget.nombre_completo} y se cerrarán sus sesiones activas.`
          }
          size="sm"
        >
          <div className="space-y-4 p-4 sm:p-5">
            {error ? (
              <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">
                {error}
              </p>
            ) : null}

            {resetResult ? (
              <>
                <div className="flex items-center gap-2 rounded-[3px] border border-linea bg-neblina px-3 py-3">
                  <code className="min-w-0 flex-1 break-all font-mono text-base font-bold tracking-wide text-tinta">
                    {resetResult.password}
                  </code>
                  <button
                    type="button"
                    className="btn-secondary min-h-11 shrink-0 px-3 text-xs"
                    onClick={copyPassword}
                  >
                    <ClipboardCopy className="h-4 w-4" />
                    {copied ? 'Copiado' : 'Copiar'}
                  </button>
                </div>
                <p className="text-xs leading-relaxed text-acero">
                  Entrega esta contraseña a {resetResult.usuario.nombre_completo}. Al iniciar
                  sesión, el sistema le exigirá cambiarla antes de continuar.
                </p>
              </>
            ) : (
              <>
                <p className="text-sm leading-relaxed text-tinta">
                  La cuenta de <span className="font-semibold">{resetTarget.username}</span> mantendrá
                  su rol y datos, pero necesitará la nueva contraseña temporal para ingresar.
                </p>
                <p className="text-xs leading-relaxed text-acero">
                  La contraseña se mostrará una sola vez en esta pantalla. No se guarda en la
                  bitácora ni se envía por correo.
                </p>
              </>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-linea bg-hueso px-4 py-4 sm:flex-row sm:justify-end sm:px-5">
            {resetResult ? (
              <button type="button" className="btn-primary" onClick={closeReset}>
                Entendido
              </button>
            ) : (
              <>
                <button type="button" className="btn-secondary" onClick={closeReset}>
                  Cancelar
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={confirmReset}
                  disabled={resetting}
                >
                  <KeyRound className="h-4 w-4" />
                  {resetting ? 'Generando…' : 'Generar contraseña'}
                </button>
              </>
            )}
          </div>
        </Modal>
      ) : null}

      {statusTarget ? (
        <Modal
          open
          onClose={() => setStatusTarget(null)}
          title={statusTarget.is_active ? 'Desactivar usuario' : 'Activar usuario'}
          size="sm"
          description={
            statusTarget.is_active
              ? 'La cuenta no podrá iniciar sesión, pero su historial se conserva.'
              : 'La cuenta podrá volver a iniciar sesión con sus credenciales vigentes.'
          }
        >
          <div className="space-y-3 p-4 sm:p-5">
            {error ? (
              <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">
                {error}
              </p>
            ) : null}
            <p className="text-sm leading-relaxed text-tinta">
              {statusTarget.nombre_completo} <span className="text-acero">(@{statusTarget.username})</span>
            </p>
            {statusTarget.is_active ? (
              <p className="text-xs leading-relaxed text-acero">
                Sus sesiones renovables se invalidarán. No se borran ventas, movimientos ni
                préstamos asociados.
                {statusTarget.rol === ROLES.ADMIN
                  ? ' Si es el último administrador activo, el sistema impedirá la operación.'
                  : ''}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col-reverse gap-2 border-t border-linea bg-hueso px-4 py-4 sm:flex-row sm:justify-end sm:px-5">
            <button type="button" className="btn-secondary" onClick={() => setStatusTarget(null)}>
              Cancelar
            </button>
            <button
              type="button"
              className={`btn-primary ${statusTarget.is_active ? 'bg-flame hover:bg-flame-dark' : ''}`}
              onClick={confirmStatus}
              disabled={statusSaving}
            >
              {statusSaving
                ? 'Guardando…'
                : statusTarget.is_active
                  ? 'Sí, desactivar'
                  : 'Sí, activar'}
            </button>
          </div>
        </Modal>
      ) : null}
    </div>
  )
}
