import { api } from './client'

export function fetchStock() {
  return api.get('/inventario/stock/')
}

export function sendInitialLoad(payload) {
  return api.post('/inventario/carga-inicial/', payload)
}
