const TONES = {
  neutral: 'border-linea bg-papel text-acero',
  blue: 'border-lpg/20 bg-lpg-soft text-lpg-dark',
  amber: 'border-brass/25 bg-brass-soft text-brass',
  red: 'border-flame/20 bg-flame/10 text-flame-dark',
  green: 'border-pino/20 bg-pino-soft text-pino',
  dark: 'border-tinta bg-tinta text-hueso',
}

export function Badge({ tone = 'neutral', dot = false, children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1 text-[11px] font-semibold leading-none ${TONES[tone]} ${className}`}
    >
      {dot ? <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" /> : null}
      {children}
    </span>
  )
}
