import { CheckCircle2, Info, X } from 'lucide-react'

export function Toast({ toast, onClose }) {
  if (!toast) return null
  const Icon = toast.tone === 'info' ? Info : CheckCircle2

  return (
    <div
      className="fixed bottom-24 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 animate-toast-in lg:bottom-6 lg:left-auto lg:right-6 lg:translate-x-0"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-start gap-3 rounded-[4px] border border-tinta/20 bg-tinta px-4 py-3.5 text-hueso shadow-xl">
        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${toast.tone === 'info' ? 'text-lpg-soft' : 'text-[#9ED4B4]'}`} />
        <p className="min-w-0 flex-1 text-sm font-medium leading-relaxed">{toast.message}</p>
        <button
          type="button"
          onClick={onClose}
          className="grid h-7 w-7 shrink-0 place-items-center rounded-[2px] text-hueso/70 hover:bg-white/10 hover:text-white"
          aria-label="Cerrar aviso"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
