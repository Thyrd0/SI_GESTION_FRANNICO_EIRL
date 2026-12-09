import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as authApi from '../api/auth'
import { apiMessage } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    authApi
      .fetchMe()
      .then(({ data }) => {
        if (!active) return
        setUser(data)
        setStatus('authenticated')
      })
      .catch(() => {
        if (!active) return
        setUser(null)
        setStatus('anonymous')
      })
    return () => {
      active = false
    }
  }, [])

  const login = useCallback(async (credentials) => {
    setError('')
    try {
      await authApi.login(credentials)
      const { data } = await authApi.fetchMe()
      setUser(data)
      setStatus('authenticated')
      return data
    } catch (requestError) {
      const message = apiMessage(requestError, 'No se pudo iniciar sesión. Revisa tus credenciales.')
      setError(message)
      throw new Error(message)
    }
  }, [])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch {
      // La sesión se cierra localmente aunque falle la llamada.
    }
    setUser(null)
    setStatus('anonymous')
  }, [])

  const refreshUser = useCallback(async () => {
    const { data } = await authApi.fetchMe()
    setUser(data)
    setStatus('authenticated')
    return data
  }, [])

  const value = useMemo(
    () => ({ user, status, error, role: user?.rol ?? null, login, logout, refreshUser }),
    [user, status, error, login, logout, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth debe usarse dentro de AuthProvider')
  return context
}
