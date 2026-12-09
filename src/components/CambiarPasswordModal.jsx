import { useEffect, useState } from 'react'
import { KeyRound, LogOut, ShieldCheck } from 'lucide-react'
import { Modal } from './Modal'
import { apiMessage } from '../api/client'
import { cambiarPassword } from '../api/usuarios'

const EMPTY_FORM = { password_actual: '', password_nueva: '', password_confirmacion: '' }

/**
 * Bloquea la sesión cuando el administrador restableció las credenciales.
 * No se puede cerrar tocando fuera ni con Escape: solo cambiando la
 * contraseña o cerrando sesión.
 */
export function CambiarPasswordModal({ open, onChanged, onLogout }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    if (!open) return
    setForm(EMPTY_FORM)
    setError('')
    setNotice('')
  }, [open])

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setSaving(true)
    try {
      await cambiarPassword(form)
      setNotice('Contraseña actualizada correctamente.')
      setForm(EMPTY_FORM)
      try {
        await onChanged?.()
      } catch {
        // La contraseña ya se cambió; un fallo al refrescar la sesión no la revierte.
      }
    } catch (requestError) {
      setError(apiMessage(requestError, 'No se pudo cambiar la contraseña.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => {}}
      dismissible={false}
      size="sm"
      title="Cambia tu contraseña"
      description="Por seguridad, la contraseña temporal debe reemplazarse antes de continuar."
    >
      <form onSubmit={submit}>
        <div className="space-y-4 p-4 sm:p-5">
          <div className="flex gap-3 rounded-[3px] border border-lpg/20 bg-lpg-soft/60 px-4 py-3 text-lpg-dark">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="text-xs leading-relaxed">
              Tu acceso fue restablecido por el administrador. Define una contraseña propia de al menos
              8 caracteres, distinta de la anterior.
            </p>
          </div>

          {error ? (
            <p className="rounded-[3px] border border-flame/30 bg-flame/5 px-4 py-3 text-sm text-flame" role="alert">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p className="rounded-[3px] border border-pino/30 bg-pino-soft px-4 py-3 text-sm text-pino" role="status">
              {notice}
            </p>
          ) : null}

          <label className="block">
            <span className="field-label">Contraseña actual</span>
            <input
              type="password"
              required
              autoFocus
              autoComplete="current-password"
              className="field-control"
              value={form.password_actual}
              onChange={(event) => update('password_actual', event.target.value)}
            />
          </label>
          <label className="block">
            <span className="field-label">Nueva contraseña</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="field-control"
              value={form.password_nueva}
              onChange={(event) => update('password_nueva', event.target.value)}
            />
            <span className="field-hint">Mínimo 8 caracteres. Evita datos personales o claves comunes.</span>
          </label>
          <label className="block">
            <span className="field-label">Confirmar nueva contraseña</span>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              className="field-control"
              value={form.password_confirmacion}
              onChange={(event) => update('password_confirmacion', event.target.value)}
            />
          </label>
        </div>

        <div className="flex flex-col gap-2 border-t border-linea bg-hueso px-4 py-4 sm:px-5">
          <button type="submit" className="btn-primary w-full" disabled={saving}>
            <KeyRound className="h-4 w-4" />
            {saving ? 'Actualizando…' : 'Cambiar contraseña'}
          </button>
          <button type="button" className="btn-secondary w-full" onClick={onLogout} disabled={saving}>
            <LogOut className="h-4 w-4" /> Cerrar sesión
          </button>
        </div>
      </form>
    </Modal>
  )
}
