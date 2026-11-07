const currency = new Intl.NumberFormat('es-PE', {
  style: 'currency',
  currency: 'PEN',
  minimumFractionDigits: 2,
})

export function money(value) {
  return currency.format(Number(value) || 0).replace('PEN', 'S/').replace(/\s+/g, ' ').trim()
}

export function number(value) {
  return new Intl.NumberFormat('es-PE').format(Number(value) || 0)
}

export function parseMoney(value) {
  if (value === '' || value === null || value === undefined) return 0
  const normalized = String(value).replace(',', '.').replace(/[^\d.]/g, '')
  const parsed = Number.parseFloat(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

export function moneyInput(value) {
  return String(value ?? '')
    .replace(',', '.')
    .replace(/[^\d.]/g, '')
    .replace(/(\..*)\./g, '$1')
}

export function initials(name) {
  return String(name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

export function saleState(total, paid) {
  const balance = Math.max(Number(total) - Number(paid), 0)
  if (balance <= 0) return { key: 'paid', label: 'Pagada', balance: 0 }
  if (Number(paid) > 0) return { key: 'partial', label: 'Pago parcial', balance }
  return { key: 'credit', label: 'Fiado', balance }
}
