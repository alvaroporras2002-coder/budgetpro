const DAY = 86_400_000
const cycles = { weekly: 7, every14: 14, every15: 15 }

export const schedules = {
  weekly: 'Semanal',
  semi: 'Quincenal · 15 y fin de mes',
  every15: 'Cada 15 días',
  every14: 'Cada 14 días',
  monthly: 'Mensual',
}

const iso = date => date.toISOString().slice(0, 10)
const at = (year, month, day) => new Date(Date.UTC(year, month, day))
const timestamp = date => Date.parse(date + 'T00:00:00Z')

export function today(date = new Date()) {
  const fields = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
  return fields.map((value, index) => String(value).padStart(index ? 2 : 4, '0')).join('-')
}

export function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value >= '1900-01-01' && value < '9999-01-01' && Number.isFinite(timestamp(value)) &&
    iso(new Date(timestamp(value))) === value
}

export const addDays = (date, days) => iso(new Date(timestamp(date) + DAY * days))
export const daysBetween = (from, to) => (timestamp(to) - timestamp(from)) / DAY
export const monthOf = date => date.slice(0, 7)

export function shiftMonth(month, increment) {
  const [year, number] = month.split('-').map(Number)
  return iso(at(year, number - 1 + increment, 1)).slice(0, 7)
}

export function dateInMonth(month, day) {
  const [year, number] = month.split('-').map(Number)
  const last = at(year, number, 0).getUTCDate()
  return iso(at(year, number - 1, day === 'last' ? last : Math.min(day, last)))
}

export function paydaysInMonth(schedule, month) {
  const first = month + '-01'
  const last = dateInMonth(month, 'last')
  if (schedule.kind === 'semi') return [month + '-15', last]
  if (schedule.kind === 'monthly') return [dateInMonth(month, schedule.day)]
  const interval = cycles[schedule.kind]
  const occurrence = Math.ceil(daysBetween(schedule.anchor, first) / interval)
  const dates = []
  for (let date = addDays(schedule.anchor, occurrence * interval); date <= last; date = addDays(date, interval)) {
    dates.push(date)
  }
  return dates
}

export function periodFor(schedule, date) {
  const month = monthOf(date)
  const dates = [-1, 0, 1].flatMap(step => paydaysInMonth(schedule, shiftMonth(month, step)))
  const index = dates.findIndex(value => value > date)
  const start = dates[index - 1]
  const next = dates[index]
  return { start, next, end: addDays(next, -1) }
}

export function contains(period, date) {
  return period.start <= date && date < period.next
}

export function datesDue(period, day) {
  const firstMonth = monthOf(period.start)
  const lastMonth = monthOf(period.end)
  const months = firstMonth === lastMonth ? [firstMonth] : [firstMonth, lastMonth]
  return months.map(month => dateInMonth(month, day)).filter(date => contains(period, date))
}

const short = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'short', timeZone: 'UTC' })
const long = new Intl.DateTimeFormat('es-CR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
export const shortDate = value => short.format(timestamp(value))
export const longDate = value => long.format(timestamp(value))
export const periodLabel = period => shortDate(period.start) + ' – ' + shortDate(period.end)
