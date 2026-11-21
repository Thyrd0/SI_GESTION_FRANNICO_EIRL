import { api } from './client'

export function fetchStock() {
  return api.get('/inventario/stock/')
}

export function fetchInitialLoadStatus() {
  return api.get('/inventario/carga-inicial/')
}

export function sendInitialLoad(payload) {
  return api.post('/inventario/carga-inicial/', payload)
}

export function listMovimientos(params) {
  return api.get('/inventario/movimientos/', { params })
}

export function createMovimiento(payload) {
  return api.post('/inventario/movimientos/', payload)
}

export function listPrestamos(params) {
  return api.get('/inventario/prestamos/', { params })
}

export function createPrestamo(payload) {
  return api.post('/inventario/prestamos/', payload)
}

export function devolverPrestamo(id, payload = {}) {
  return api.post(`/inventario/prestamos/${id}/devolver/`, payload)
}
