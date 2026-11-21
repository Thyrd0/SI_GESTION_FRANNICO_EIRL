import { useCallback, useEffect, useState } from 'react'
import { Pencil, Plus, Search } from 'lucide-react'
import { Modal } from '../components/Modal'
import { apiMessage } from '../api/client'
import { createClient, listClients, toggleClient, updateClient } from '../api/clientes'

const EMPTY_CLIENT = { nombre: '', documento: '', telefono: '', direccion_referencia: '' }

export function Clientes() {
  const [clients, setClients] = useState([])
  const [query, setQuery] = useState('')
  const [tipo, setTipo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState(EMPTY_CLIENT)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await listClients({ q: query, tipo })
      setClients(Array.isArray(data) ? data : data.results ?? [])
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cargar los clientes.'))
    } finally {
      setLoading(false)
    }
  }, [query, tipo])

  useEffect(() => {
    const timer = window.setTimeout(load, 250)
    return () => window.clearTimeout(timer)
  }, [load])

  function openCreate() {
    setEditing(null)
    setCreating(true)
    setForm(EMPTY_CLIENT)
  }

  function openEdit(client) {
    setEditing(client)
    setCreating(false)
    setForm({
      nombre: client.nombre,
      documento: client.documento,
      telefono: client.telefono ?? '',
      direccion_referencia: client.direccion_referencia ?? '',
    })
  }

  async function save(event) {
    event.preventDefault()
    setError('')
    try {
      if (editing) await updateClient(editing.id, form)
      else await createClient(form)
      setNotice(editing ? 'Cliente actualizado.' : 'Cliente registrado.')
      setEditing(null)
      setCreating(false)
      await load()
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo guardar el cliente.'))
    }
  }

  async function changeStatus(client) {
    setError('')
    try {
      await toggleClient(client.id, !client.activo)
      setNotice(client.activo ? 'Cliente desactivado.' : 'Cliente activado.')
      await load()
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cambiar el estado.'))
    }
  }

  return (
    <div className="space-y-6 pb-12">
      <header className="border-b border-linea pb-4">
        <p className="eyebrow">Módulo de clientes / FranNico GLP</p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-tinta sm:text-3xl">Clientes</h1>
        <p className="mt-1 text-sm text-acero">
          Datos de identificación y referencia para ventas, préstamos y cobros.
        </p>
      </header>

      {error ? <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">{error}</p> : null}
      {notice ? <p className="rounded-[3px] border border-pino/30 bg-pino-soft px-4 py-3 text-sm text-pino" role="status">{notice}</p> : null}

      <section className="overflow-hidden rounded-[3px] border border-linea bg-papel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linea px-4 py-3 sm:px-5">
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar por nombre o DNI/RUC"
                className="field-control h-11 pl-9"
                aria-label="Buscar clientes"
              />
            </div>
            <select
              value={tipo}
              onChange={(event) => setTipo(event.target.value)}
              className="h-11 rounded-[3px] border border-linea bg-white px-3 text-sm"
              aria-label="Filtrar por tipo de cliente"
            >
              <option value="">Todos los tipos</option>
              <option value="IDENTIFICADO">Identificados</option>
              <option value="CASUAL">Casuales</option>
            </select>
          </div>
          <button type="button" onClick={openCreate} className="btn-primary text-sm">
            <Plus className="h-4 w-4" /> Nuevo cliente
          </button>
        </div>

        {loading ? (
          <p className="px-5 py-10 text-center text-sm text-acero">Cargando clientes…</p>
        ) : clients.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-acero">No hay clientes para este filtro.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-linea bg-neblina/60 text-[11px] font-bold uppercase tracking-wider text-acero">
                <tr>
                  <th className="px-4 py-3 sm:px-5">Cliente</th>
                  <th className="px-4 py-3">Documento</th>
                  <th className="px-4 py-3">Teléfono</th>
                  <th className="px-4 py-3">Referencia</th>
                  <th className="px-4 py-3 text-right sm:px-5">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-linea">
                {clients.map((client) => (
                  <tr key={client.id} className={client.activo ? '' : 'opacity-60'}>
                    <td className="px-4 py-3 sm:px-5 font-semibold text-tinta">{client.nombre}</td>
                    <td className="px-4 py-3 tabular-nums text-acero">{client.documento}</td>
                    <td className="px-4 py-3 text-acero">{client.telefono || '—'}</td>
                    <td className="px-4 py-3 text-xs text-acero">{client.direccion_referencia || '—'}</td>
                    <td className="px-4 py-3 sm:px-5">
                      <div className="flex justify-end gap-1.5">
                        <button type="button" className="btn-quiet min-h-10 px-2 text-xs" onClick={() => openEdit(client)}>
                          <Pencil className="h-3.5 w-3.5" /> Editar
                        </button>
                        <button type="button" className="btn-quiet min-h-10 px-2 text-xs" onClick={() => changeStatus(client)}>
                          {client.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editing || creating ? (
        <Modal open onClose={() => { setEditing(null); setCreating(false) }} title={editing ? 'Editar cliente' : 'Nuevo cliente'} size="sm">
          <form onSubmit={save}>
            <div className="space-y-4 p-4 sm:p-5">
              <label className="block">
                <span className="field-label">Nombre o razón social</span>
                <input required autoFocus className="field-control" value={form.nombre} onChange={(event) => setForm({ ...form, nombre: event.target.value })} />
              </label>
              <label className="block">
                <span className="field-label">DNI o RUC</span>
                <input required className="field-control" value={form.documento} onChange={(event) => setForm({ ...form, documento: event.target.value })} />
              </label>
              <label className="block">
                <span className="field-label">Teléfono</span>
                <input className="field-control" value={form.telefono} onChange={(event) => setForm({ ...form, telefono: event.target.value })} />
              </label>
              <label className="block">
                <span className="field-label">Dirección / referencia</span>
                <textarea className="field-control h-auto min-h-20 py-2" value={form.direccion_referencia} onChange={(event) => setForm({ ...form, direccion_referencia: event.target.value })} />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-linea bg-hueso px-4 py-4 sm:px-5">
              <button type="button" className="btn-secondary" onClick={() => { setEditing(null); setCreating(false) }}>Cancelar</button>
              <button type="submit" className="btn-primary">Guardar</button>
            </div>
          </form>
        </Modal>
      ) : null}
    </div>
  )
}
