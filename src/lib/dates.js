const DAY_MS = 24 * 60 * 60 * 1000
const SHORT_MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']

export function startOfToday() {
  const date = new Date()
  date.setHours(0, 0, 0, 0)
  return date
}

export function addDays(date, days) {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

export function isoDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function parseISODate(value) {
  if (!value) return null
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day, 12, 0, 0, 0)
}

export function daysBetween(from, to) {
  const first = new Date(from)
  const second = new Date(to)
  first.setHours(12, 0, 0, 0)
  second.setHours(12, 0, 0, 0)
  return Math.round((second - first) / DAY_MS)
}

export function capitalize(value) {
  if (!value) return ''
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function longDate(value) {
  const date = typeof value === 'string' ? parseISODate(value) : value
  if (!date) return ''
  return capitalize(
    new Intl.DateTimeFormat('es-PE', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
      .format(date)
      .replace(',', ''),
  )
}

export function shortDate(value, includeYear = false) {
  const date = typeof value === 'string' ? parseISODate(value) : value
  if (!date) return ''
  const base = `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`
  return includeYear ? `${base} ${date.getFullYear()}` : base
}

export function timeLabel(value) {
  const date = typeof value === 'string' ? new Date(value) : value
  if (!date || Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat('es-PE', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

export function dueInfo(commitment, fallbackFrom, fallbackDays = 7) {
  let target = parseISODate(commitment)
  let automatic = false

  if (!target) {
    target = addDays(parseISODate(fallbackFrom) || startOfToday(), fallbackDays)
    automatic = true
  }

  const diff = daysBetween(startOfToday(), target)
  let label = `Vence el ${shortDate(target)}`
  let tone = 'neutral'

  if (diff < 0) {
    label = diff === -1 ? 'Venció ayer' : `Vencido hace ${Math.abs(diff)} días`
    tone = 'danger'
  } else if (diff === 0) {
    label = 'Vence hoy'
    tone = 'warning'
  } else if (diff === 1) {
    label = 'Vence mañana'
    tone = 'warning'
  } else if (diff <= 3) {
    label = `Vence en ${diff} días`
    tone = 'warning'
  }

  return { target, automatic, diff, label, tone }
}
