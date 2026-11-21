import { api } from './client'

export function login(credentials) {
  return api.post('/auth/login/', credentials)
}

export function fetchMe() {
  return api.get('/auth/me/')
}

export function logout() {
  return api.post('/auth/logout/')
}

export function listRepartidores() {
  return api.get('/auth/repartidores/')
}
