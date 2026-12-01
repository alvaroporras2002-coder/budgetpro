import { validDate } from './calendar.js'

export const RATE_URL = 'https://api.frankfurter.dev/v2/rate/USD/CRC'

export async function referenceRate() {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8500)
  let value
  try {
    const response = await fetch(RATE_URL, { signal: controller.signal, referrerPolicy: 'no-referrer' })
    if (!response.ok) throw new Error('No se pudo consultar el tipo de cambio.')
    value = await response.json()
  } finally {
    clearTimeout(timeout)
  }
  if (value.base !== 'USD' || value.quote !== 'CRC' || !validDate(value.date) ||
      !Number.isFinite(value.rate) || value.rate <= 0 || value.rate > 100000) {
    throw new Error('La referencia recibida no es válida.')
  }
  return { rate: value.rate, date: value.date }
}
