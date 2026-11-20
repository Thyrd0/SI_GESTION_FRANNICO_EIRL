import { api } from './client'

export function listProducts(params) {
  return api.get('/productos/catalogo/', { params })
}

export function createProduct(payload) {
  return api.post('/productos/catalogo/', payload)
}

export function updateProduct(id, payload) {
  return api.patch(`/productos/catalogo/${id}/`, payload)
}

export function toggleProduct(id, activo) {
  return updateProduct(id, { activo })
}

export function updatePrice(id, payload) {
  return api.post(`/productos/catalogo/${id}/actualizar-precio/`, payload)
}

export function bulkUpdatePrices(payload) {
  return api.post('/productos/catalogo/actualizar-precios/', payload)
}

export function listPriceHistory(params) {
  return api.get('/productos/precios-historicos/', { params })
}
