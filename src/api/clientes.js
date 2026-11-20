import { api } from './client'

export function listClients(params) {
  return api.get('/clientes/', { params })
}

export function createClient(payload) {
  return api.post('/clientes/', payload)
}

export function updateClient(id, payload) {
  return api.patch(`/clientes/${id}/`, payload)
}

export function toggleClient(id, activo) {
  return updateClient(id, { activo })
}
