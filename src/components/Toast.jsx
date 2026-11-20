import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, Info, X } from 'lucide-react'

const VISIBLE_DURATION = 5000
const EXIT_DURATION = 180

export function Toast({ toast, onClose }) {
  const [closing, setClosing] = useState(false)
  const closingRef = useRef(false)
  const hideTimer = useRef(null)
  const exitTimer = useRef(null)
  const onCloseRef = useRef(onClose)

  onCloseRef.current = onClose

  const requestClose = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) {
      onCloseRef.current()
      return
    }
    exitTimer.current = window.setTimeout(() => onCloseRef.current(), EXIT_DURATION)
  }, [])

  const toastId = toast?.id

  useEffect(() => {
    if (!toastId) return undefined
    closingRef.current = false
    setClosing(false)
    window.clearTimeout(exitTimer.current)
    hideTimer.current = window.setTimeout(requestClose, VISIBLE_DURATION)
    return () => window.clearTimeout(hideTimer.current)
  }, [toastId, requestClose])

  useEffect(
    () => () => {
      window.clearTimeout(hideTimer.current)
      window.clearTimeout(exitTimer.current)
    },
    [],
  )

  if (!toast) return null
  const Icon = toast.tone === 'info' ? Info : CheckCircle2

  return (
    <div
      className="pointer-events-none fixed bottom-24 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 lg:bottom-6 lg:left-auto lg:right-6 lg:translate-x-0"
      role="status"
      aria-live="polite"
    >
      <div
        className={`pointer-events-auto flex items-start gap-3 rounded-[3px] border border-tinta/20 bg-tinta px-4 py-3.5 text-hueso shadow-[3px_3px_0_rgba(24,36,38,0.22)] ${
          closing ? 'animate-toast-out' : 'animate-toast-in'
        }`}
      >
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${toast.tone === 'info' ? 'text-lpg-soft' : 'text-[#9ED4B4]'}`} />
        <p className="min-w-0 flex-1 text-sm font-medium leading-relaxed">{toast.message}</p>
        <button
          type="button"
          onClick={requestClose}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-[3px] text-hueso/70 hover:bg-white/10 hover:text-white"
          aria-label="Cerrar aviso"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
