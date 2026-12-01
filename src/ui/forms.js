import { hasOwn } from '../domain/data.js'
import { planningPeriod, periodLabel, schedules, today, validDate } from '../domain/calendar.js'
import { currencies, money, parseMinor } from '../domain/money.js'
import { button, esc } from './components.js'

export class FieldError extends Error {
  constructor(message, field) {
    super(message)
    this.field = field
  }
}

export function amountValue(fields, field, { zero = false, optional = false } = {}) {
  const raw = fields.get(field)
  if (!String(raw ?? '').trim() && optional) return null
  const parsed = parseMinor(raw)
  if (parsed === null || (!zero && !parsed)) throw new FieldError('Ingresa un monto válido con hasta dos decimales.', field)
  return parsed
}

export function requiredText(fields, field) {
  const name = String(fields.get(field) || '').trim()
  if (!name) throw new FieldError('Completa este campo.', field)
  return name
}

export function dateValue(fields, field, max = '9998-12-31') {
  const date = fields.get(field)
  if (!validDate(date) || date > max) throw new FieldError('Elige una fecha válida.', field)
  return date
}

export function currencyValue(fields) {
  const currency = fields.get('currency')
  if (!currencies.includes(currency)) throw new FieldError('Selecciona CRC o USD.', 'currency')
  return currency
}

export function scheduleValue(fields, previous) {
  const kind = fields.get('schedule')
  if (!hasOwn(schedules, kind)) throw new FieldError('Selecciona una frecuencia.', 'schedule')
  const anchor = ['weekly', 'every14', 'every15'].includes(kind) ? dateValue(fields, 'anchor') : previous.anchor
  const day = kind === 'monthly' ? Number(fields.get('day')) : previous.day
  if (!Number.isInteger(day) || day < 1 || day > 31) throw new FieldError('Elige un día del 1 al 31.', 'day')
  return { kind, anchor, day }
}

export function updateSchedule(form) {
  const change = event => {
    if (event && event.target.name !== 'schedule') return
    const kind = form.elements.schedule.value
    const anchor = form.querySelector('[data-schedule-anchor]')
    const day = form.querySelector('[data-schedule-day]')
    anchor.hidden = !['weekly', 'every14', 'every15'].includes(kind)
    day.hidden = kind !== 'monthly'
    form.elements.anchor.required = !anchor.hidden
    form.elements.day.required = !day.hidden
  }
  change()
  form.addEventListener('change', change)
}

export function dateFeedback(form, context, name = 'date') {
  const change = () => {
    const date = form.elements[name]?.value
    const output = form.querySelector('[data-date-feedback]')
    if (!output || !validDate(date)) return
    const target = planningPeriod(context.state.settings, date)
    output.textContent = target.start === context.period.start ? '' : 'Se guardará en el período del ' + periodLabel(target) + '.'
  }
  change()
  form.elements[name]?.addEventListener('input', change)
}

export function upsert(items, value) {
  const index = items.findIndex(item => item.id === value.id)
  if (index < 0) items.push(value)
  else items[index] = value
}

export function remove(items, id) {
  const index = items.findIndex(item => item.id === id)
  if (index >= 0) items.splice(index, 1)
}

export function defaultDate(period) {
  const now = today()
  return now < period.start ? now : now > period.end ? period.end : now
}

export function deleteButton(id, kind, label = 'Eliminar') {
  return button(label, kind, { id, className: 'destructive' })
}

export function dueField(date, name = 'due') {
  return `<label>Vencimiento<select name="${esc(name)}"><option value="">Sin fecha · reservar por cobro</option>
    <option value="last"${date === 'last' ? ' selected' : ''}>Último día del mes</option>
    ${Array.from({ length: 31 }, (_, index) => index + 1).map(day => `<option value="${day}"${date === day ? ' selected' : ''}>Día ${day}</option>`).join('')}
  </select></label>`
}

export const dueValue = (fields, name = 'due') => {
  const value = fields.get(name)
  return value === 'last' ? value : value ? Number(value) : null
}

export const inputMoney = (fields, name, currency, options) => {
  const value = amountValue(fields, name, options)
  return value === null ? null : money(value, currency)
}

export function selectOptions(list, selected) {
  return list.map(([value, label]) => `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(label)}</option>`).join('')
}
