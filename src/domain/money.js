export const currencies = ['CRC', 'USD']
export const MAX_CENTS = 99_999_999_999

export function money(minor, currency) {
  return { minor, currency }
}

export function parseMinor(input) {
  const value = String(input ?? '').trim().replace(',', '.')
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split('.')
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return Number.isSafeInteger(minor) && minor <= MAX_CENTS ? minor : null
}

export function moneyInput(value) {
  return value ? String(value.minor / 100) : ''
}

export function convert(minor, from, to, rate) {
  if (from === to) return minor
  if (!Number.isFinite(rate) || rate <= 0) return null
  return Math.round(from === 'USD' ? minor * rate : minor / rate)
}

export function formatted(minor, currency) {
  const digits = currency === 'CRC' && minor % 100 === 0 ? 0 : 2
  return new Intl.NumberFormat('es-CR', {
    style: 'currency', currency, minimumFractionDigits: digits, maximumFractionDigits: digits,
  }).format(minor / 100)
}

export function allocate(total, weights) {
  const sum = weights.reduce((result, weight) => result + weight, 0)
  if (!sum) return weights.map(() => 0)
  const shares = weights.map((weight, index) => {
    const exact = total * (weight / sum)
    return { index, amount: Math.floor(exact), remainder: exact % 1 }
  })
  const missing = total - shares.reduce((result, share) => result + share.amount, 0)
  const sorted = shares.slice().sort((a, b) => b.remainder - a.remainder || a.index - b.index)
  sorted.slice(0, missing).forEach(share => { share.amount += 1 })
  return shares.map(share => share.amount)
}
