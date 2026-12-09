import { api } from './client'

// Administración de usuarios y roles (solo ADMIN).
export function listUsuarios(params = {}) {
  return api.get('/auth/usuarios/', { params })
}

export function createUsuario(payload) {
  return api.post('/auth/usuarios/', payload)
}

export function updateUsuario(id, payload) {
  return api.patch(`/auth/usuarios/${id}/`, payload)
}

export function activarUsuario(id) {
  return api.post(`/auth/usuarios/${id}/activar/`)
}

export function desactivarUsuario(id) {
  return api.post(`/auth/usuarios/${id}/desactivar/`)
}

export function restablecerPassword(id) {
  return api.post(`/auth/usuarios/${id}/restablecer-password/`)
}

// Auditoría de permisos: matriz por rol y bitácora de cambios.
export function fetchPermisos() {
  return api.get('/auth/permisos/')
}

export function listAuditoria(params = {}) {
  return api.get('/auth/auditoria/', { params })
}

// Cambio de contraseña del propio usuario autenticado.
export function cambiarPassword(payload) {
  return api.post('/auth/cambiar-password/', payload)
}
