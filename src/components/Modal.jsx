import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
const CLOSE_DURATION = 180

export function Modal({ open, onClose, title, description, children, size = 'md', dismissible = true }) {
  const panelRef = useRef(null)
  const closeTimer = useRef(null)
  const closingRef = useRef(false)
  const onCloseRef = useRef(onClose)
  const dismissibleRef = useRef(dismissible)
  const [closing, setClosing] = useState(false)
  const titleId = useId()
  const descriptionId = useId()

  onCloseRef.current = onClose
  dismissibleRef.current = dismissible

  // Toda salida pasa por aquí: mismo camino de entrada y foco devuelto al origen.
  const requestClose = useCallback(() => {
    if (!dismissibleRef.current) return
    if (closingRef.current) return
    closingRef.current = true
    setClosing(true)

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (reduceMotion) {
      onCloseRef.current()
      return
    }
    closeTimer.current = window.setTimeout(() => onCloseRef.current(), CLOSE_DURATION)
  }, [])

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  useEffect(() => {
    if (!open) return undefined

    closingRef.current = false
    setClosing(false)
    const previousFocus = document.activeElement
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const timer = window.setTimeout(() => panelRef.current?.focus(), 20)

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault()
        requestClose()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const items = Array.from(panelRef.current.querySelectorAll(FOCUSABLE)).filter(
        (element) => element.offsetParent !== null,
      )
      if (items.length === 0) {
        event.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [open, requestClose])

  if (!open) return null

  const widths = {
    sm: 'sm:max-w-md',
    md: 'sm:max-w-lg',
    lg: 'sm:max-w-2xl',
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div
        className={`absolute inset-0 bg-tinta/60 ${closing ? 'animate-fade-out' : 'animate-fade-in'}`}
        onClick={requestClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        className={`relative flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-[18px] border border-linea bg-hueso outline-none sm:rounded-[5px] ${
          closing ? 'animate-sheet-out' : 'animate-sheet-in'
        } ${widths[size]}`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-linea bg-papel px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id={titleId} className="font-display text-xl font-bold tracking-[-0.02em] text-tinta sm:text-2xl">
              {title}
            </h2>
            {description ? (
              <p id={descriptionId} className="mt-1 text-sm leading-relaxed text-acero">
                {description}
              </p>
            ) : null}
          </div>
          {dismissible ? (
            <button
              type="button"
              onClick={requestClose}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-[3px] text-acero hover:bg-neblina hover:text-tinta"
              aria-label="Cerrar"
            >
              <X className="h-5 w-5" />
            </button>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </div>
    </div>,
    document.body,
  )
}
