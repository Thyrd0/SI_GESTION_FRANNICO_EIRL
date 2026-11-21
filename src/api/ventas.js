import { api } from './client'

export function listVentas(params) {
  return api.get('/ventas/ventas/', { params })
}

export function listPagosFise(params) {
  return api.get('/ventas/pagos/', { params })
}

export function conciliarPago(id) {
  return api.post(`/ventas/pagos/${id}/conciliar/`)
}

export function anularVenta(id, motivo) {
  return api.post(`/ventas/ventas/${id}/anular/`, { motivo })
}
