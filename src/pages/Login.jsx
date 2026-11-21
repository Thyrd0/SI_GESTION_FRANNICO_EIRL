import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { LockKeyhole, User } from 'lucide-react'
import { Brand } from '../components/Brand'
import { useAuth } from '../context/AuthContext'

export function Login() {
  const { login, error } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Si no viene de una ruta protegida, "/" deriva según el rol del usuario.
  const destination = location.state?.from?.pathname ?? '/'

  async function handleSubmit(event) {
    event.preventDefault()
    if (!username.trim() || !password) return
    setSubmitting(true)
    try {
      await login({ username: username.trim(), password })
      navigate(destination, { replace: true })
    } catch {
      // El mensaje ya está en AuthContext.
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-hueso px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Brand />
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-[3px] border border-linea bg-papel"
          aria-labelledby="login-title"
        >
          <div className="border-b border-linea px-5 py-5 sm:px-6">
            <p className="eyebrow">Acceso al sistema</p>
            <h1 id="login-title" className="mt-2 font-display text-3xl font-bold tracking-[-0.03em] text-tinta">
              Iniciar sesión
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-acero">
               Bienvenido al sistema de gestión FranNico GLP. Usa tu usuario asignado para iniciar sesión.        
            </p>
          </div>

          <div className="space-y-4 px-5 py-5 sm:px-6">
            <div>
              <label htmlFor="usuario" className="field-label">
                Usuario
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
                <input
                  id="usuario"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  className="field-control pl-9"
                  placeholder="Tu usuario"
                />
              </div>
            </div>

            <div>
              <label htmlFor="clave" className="field-label">
                Contraseña
              </label>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-acero" />
                <input
                  id="clave"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="field-control pl-9"
                  placeholder="Tu contraseña"
                />
              </div>
            </div>

            {error ? (
              <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-3 py-2.5 text-sm text-flame" role="alert">
                {error}
              </p>
            ) : null}
          </div>

          <div className="border-t border-linea bg-hueso px-5 py-4 sm:px-6">
            <button type="submit" disabled={submitting} className="btn-primary h-14 w-full">
              {submitting ? 'Ingresando…' : 'Ingresar'}
            </button>
          </div>
        </form>
      </div>
    </main>
  )
}
