export function formatNumber(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '0'
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(number)
}

export function formatMoney(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '0.00'
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(number)
}

export function formatDate(value) {
  if (!value) return ''
  const text = String(value)
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (match) return `${match[3]}-${match[2]}-${match[1]}`
  return text
}

export function formatDateTime(value) {
  if (!value) return ''
  const text = String(value)
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/)
  if (match) return `${match[3]}-${match[2]}-${match[1]} ${match[4]}:${match[5]}`
  return formatDate(value)
}

export function dash(value) {
  if (value === null || value === undefined) return '—'
  const text = String(value).trim()
  return text || '—'
}

export function toNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

export function isActiveStatus(value) {
  return String(value || '').trim().toUpperCase() === 'A'
}
