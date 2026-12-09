import { api } from './client'

export function listZonas() {
  return api.get('/reparto/zonas/')
}

export function listPedidos(params) {
  return api.get('/reparto/pedidos/', { params })
}

export function createPedido(payload) {
  return api.post('/reparto/pedidos/', payload)
}

export function asignarPedido(id, repartidor) {
  return api.post(`/reparto/pedidos/${id}/asignar/`, { repartidor })
}

export function entregarPedido(id, payload) {
  return api.post(`/reparto/pedidos/${id}/entregar/`, payload)
}

export function noEntregarPedido(id, motivo) {
  return api.post(`/reparto/pedidos/${id}/no-entregar/`, { motivo })
}

export function reabrirPedido(id) {
  return api.post(`/reparto/pedidos/${id}/reabrir/`)
}

export function listCierres(params) {
  return api.get('/reparto/cierres/', { params })
}

export function createCierre(payload) {
  return api.post('/reparto/cierres/', payload)
}

export function conciliarCierre(id, payload) {
  return api.post(`/reparto/cierres/${id}/conciliar/`, payload)
}
