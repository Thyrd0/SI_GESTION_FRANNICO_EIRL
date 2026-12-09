import axios from 'axios'

const envBaseURL = import.meta.env.VITE_API_URL?.trim()
// Si no hay VITE_API_URL usamos el mismo host de la página (localhost o 127.0.0.1),
// para que la cookie de sesión sea del mismo sitio y el navegador la envíe.
const pageHost = typeof window !== 'undefined' ? window.location.hostname : '127.0.0.1'
const rawBaseURL = (envBaseURL || `http://${pageHost}:8000`).replace(/\/+$/, '')
// Las rutas de la API viven bajo /api/. Aceptamos que VITE_API_URL ya lo incluya.
const baseURL = rawBaseURL.endsWith('/api') ? rawBaseURL : `${rawBaseURL}/api`

if (import.meta.env.DEV && typeof window !== 'undefined') {
  const apiHost = new URL(baseURL).hostname
  if (apiHost !== window.location.hostname) {
    console.warn(
      `[api] El backend está en "${apiHost}" y la app en "${window.location.hostname}". ` +
        'La cookie de sesión no se enviará entre hosts distintos; usa el mismo host para ambos.',
    )
  }
}

export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

let refreshPromise = null

function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = api.post('/auth/refresh/').finally(() => {
      refreshPromise = null
    })
  }
  return refreshPromise
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const status = error.response?.status
    // Solo login/refresh/logout quedan fuera del reintento: el resto de la API
    // (incluido /auth/me/ y /auth/usuarios/) se reintenta tras renovar la cookie.
    const isAuthEndpoint = /\/(login|refresh|logout)\/?$/.test(original?.url ?? '')

    if (status === 401 && original && !original._retry && !isAuthEndpoint) {
      original._retry = true
      try {
        await refreshSession()
        return api(original)
      } catch (refreshError) {
        return Promise.reject(refreshError)
      }
    }

    return Promise.reject(error)
  },
)

// DRF pagina con { count, results }; las pantallas trabajan con arreglos.
export function rows(data) {
  if (Array.isArray(data)) return data
  return data?.results ?? []
}

export function apiMessage(error, fallback = 'No se pudo completar la operación.') {
  const data = error.response?.data
  if (!data) return fallback
  if (typeof data === 'string') return data
  if (data.detail) return data.detail
  if (data.error) return data.error
  const firstKey = Object.keys(data)[0]
  const firstValue = data[firstKey]
  return Array.isArray(firstValue) ? firstValue[0] : typeof firstValue === 'string' ? firstValue : fallback
}
