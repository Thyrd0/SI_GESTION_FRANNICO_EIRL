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

// RF-VEN-03: cobro posterior de un fiado o saldo parcial.
export function registrarPago(id, payload) {
  return api.post(`/ventas/${id}/pagos/`, payload)
}

// RF-VEN-07/HU-15: ventas, pagos, saldo y préstamos activos del cliente.
export function fetchEstadoCuenta(clienteId) {
  return api.get('/ventas/ventas/estado-cuenta/', { params: { cliente: clienteId } })
}

// Alerta de fiados vencidos y totales de cobranza del rol actual.
export function fetchResumenCobranza() {
  return api.get('/ventas/ventas/resumen-cobranza/')
}
