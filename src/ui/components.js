import { hasOwn } from '../domain/data.js'
import { formatted, moneyInput } from '../domain/money.js'
import { longDate, periodLabel, schedules, shortDate } from '../domain/calendar.js'

const paths = {
  home: '<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 21v-7h6v7"/>',
  plan: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 9h16m-9 0v11"/>',
  trophy: '<path d="M8 21h8m-4-4v4M7 4h10v6a5 5 0 0 1-10 0zm0 2H4v2a3 3 0 0 0 3 3m10-5h3v2a3 3 0 0 1-3 3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  activity: '<path d="M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zm2 5h8m-8 4h8m-8 4h4"/>',
  settings: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="var(--control-bg,var(--surface))"/><circle cx="15" cy="17" r="2.5" fill="var(--control-bg,var(--surface))"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  left: '<path d="m14 6-6 6 6 6"/>',
  right: '<path d="m10 6 6 6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4m8-4v4m-8 8h2m4 0h2"/>',
  wallet: '<path d="M20 8V6a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14a1 1 0 0 1 1 1v7a2 2 0 0 1-2 2H6a3 3 0 0 1-3-3V7"/><path d="M21 13h-5a2 2 0 0 0 0 4h5"/>',
  check: '<path d="m5 12 4 4 10-10"/>',
  food: '<path d="M4 3v6a3 3 0 0 0 6 0V3m-3 0v18m13 0V3c-4 3-5 7-5 11h5"/>',
  car: '<path d="m5 11 2-5h10l2 5M5 19v2m14-2v2"/><rect x="3" y="11" width="18" height="8" rx="2"/><path d="M7 15h1m8 0h1"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
  coffee: '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Zm13 1h2a2 2 0 0 1 0 4h-2M3 22h17M8 3v3m5-3v3"/>',
  debt: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18m-14 5h4"/>',
  tag: '<path d="M4 4h7l9 9a2 2 0 0 1 0 3l-4 4a2 2 0 0 1-3 0l-9-9z"/><path d="M8 8h.01"/>',
  bag: '<path d="M5 8h14l2 13H3zM9 9V6a3 3 0 0 1 6 0v3"/>',
  heart: '<path d="M20.5 5.7a5 5 0 0 0-7 0L12 7.2l-1.5-1.5a5 5 0 0 0-7 7L12 21l8.5-8.3a5 5 0 0 0 0-7z"/>',
  plane: '<path d="m22 2-7 20-4-9-9-4 20-7ZM11 13 22 2"/>',
  receipt: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM9 8h6m-6 4h6m-6 4h3"/>',
  exchange: '<path d="M3 8h17m-4-4 4 4-4 4m5 4H4m4-4-4 4 4 4"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/>',
  chart: '<path d="M4 4v16h16M8 15l4-5 3 2 5-6"/>',
  edit: '<path d="m4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4"/>',
  menu: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
}

export function icon(name) {
  return '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (hasOwn(paths, name) ? paths[name] : paths.tag) + '</svg>'
}

export const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])

export function button(label, action, { className = 'secondary', id = '', symbol = '', title = '' } = {}) {
  return `<button type="button" class="${className}" data-action="${action}"${id ? ` data-id="${esc(id)}"` : ''}
    ${title ? ` aria-label="${esc(title)}" title="${esc(title)}"` : ''}>${symbol ? icon(symbol) : ''}${label ? `<span>${esc(label)}</span>` : ''}</button>`
}

export function amount(value, currency, className = '') {
  return `<span class="amount ${className}">${esc(formatted(value, currency))}</span>`
}
export const original = ({ minor, currency }) => amount(minor, currency)
export const currencyOptions = (selected, all = ['CRC', 'USD']) =>
  all.map(value => `<option value="${value}"${selected === value ? ' selected' : ''}>${value}</option>`).join('')

export function figure(label, value, currency, className = '') {
  return `<div class="figure ${className}"><span>${esc(label)}</span>${amount(value, currency)}</div>`
}

export function row({ symbol, title, subtitle, right = '', action, id, className = '' }) {
  const content = `<span class="row-icon">${icon(symbol)}</span><span class="row-copy"><strong>${esc(title)}</strong>
    ${subtitle ? `<small>${esc(subtitle)}</small>` : ''}</span><span class="row-end">${right}</span>`
  return action ? `<button type="button" class="item-row ${className}" data-action="${action}" data-id="${esc(id)}">${content}</button>` :
    `<div class="item-row ${className}">${content}</div>`
}

export function empty(symbol, text, action = '') {
  return `<div class="empty"><span class="empty-icon">${icon(symbol)}</span><p>${esc(text)}</p>${action}</div>`
}

export function section(title, body, extra = '', className = '') {
  return `<section class="section ${className}"><div class="section-head"><h2>${esc(title)}</h2>${extra}</div>${body}</section>`
}

export function periods(period, current) {
  return `<div class="period-picker">
      ${button('', 'previous', { className: 'icon-button', title: 'Período anterior', symbol: 'left' })}
      <button class="period-current" data-action="calendar" type="button">
        ${icon('calendar')}<span>${esc(periodLabel(period))}</span>${icon('down')}
      </button>
      ${button('', 'next', { className: 'icon-button', title: 'Período siguiente', symbol: 'right' })}
    </div>${current ? '' : button('Volver al actual', 'current', { className: 'subtle period-return' })}`
}

export function scheduleFields(settings) {
  const { schedule } = settings
  return `<label>Frecuencia de cobro<select name="schedule">${Object.entries(schedules).map(([key, label]) =>
    `<option value="${key}"${schedule.kind === key ? ' selected' : ''}>${esc(label)}</option>`).join('')}</select></label>
    <label data-schedule-anchor>Fecha de un cobro de referencia<input name="anchor" type="date" min="1900-01-01" value="${esc(schedule.anchor)}"></label>
    <label data-schedule-day>Día del mes<input name="day" type="number" min="1" max="31" step="1" value="${schedule.day}"></label>`
}

export function moneyField(label, name, value = '', { required = false, first = false } = {}) {
  return `<label>${esc(label)}<input name="${name}" inputmode="decimal" type="text" maxlength="16"
    placeholder="0" autocomplete="off" value="${esc(typeof value === 'object' ? moneyInput(value) : value)}"
    ${required ? 'required' : ''} ${first ? 'data-first' : ''}></label>`
}

export function field(label, name, value = '', attrs = '') {
  return `<label>${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`
}

export const dateField = (label, name, value, extra = '') =>
  field(label, name, value, 'type="date" min="1900-01-01" max="9998-12-31" ' + extra)

export function details(title, body, symbol = '') {
  return `<details class="fold"><summary>${symbol ? icon(symbol) : ''}<span>${esc(title)}</span>${icon('down')}</summary><div class="fold-body">${body}</div></details>`
}

export function rateAlert(model) {
  return model.missingConversion ? `<div class="inline-alert">${icon('info')}<p>Estas sumas incluyen importes en <strong>${model.currency}</strong>.
    Agrega un tipo de cambio para sumar ${model.otherCurrencies.join(' y ')}.</p>${button('Tipo de cambio', 'currency', { className: 'subtle' })}</div>` : ''
}

export function movementRow(item, type = item.type) {
  const title = item.name || item.label || ({ income: 'Pago del período', plan: 'Plan guardado' })[type]
  const label = { saving: 'Aporte', expense: item.commitmentId || item.debtId ? 'Pago' : 'Gasto', extra: 'Ingreso extra',
    income: item.received ? 'Ingreso' : 'Ingreso previsto', plan: 'Plan del período' }[type]
  const action = { expense: 'movement', saving: 'movement', income: 'income', extra: 'extra-detail', plan: 'plan-detail' }[type]
  const symbol = { expense: item.commitmentId || item.debtId ? 'check' : 'receipt', saving: 'target', income: 'wallet',
    extra: 'plus', plan: 'plan' }[type]
  const sign = type === 'expense' || type === 'saving' ? '−' : item.amount ? '+' : ''
  return row({ symbol, title, subtitle: label + ' · ' + shortDate(item.date), action, id: item.id,
    right: item.amount ? `<span class="${type === 'income' || type === 'extra' ? 'positive' : ''}">${sign}${original(item.amount)}</span>` : icon('right') })
}

export function nextPayText(period) {
  return 'Próximo cobro el ' + longDate(period.next)
}
