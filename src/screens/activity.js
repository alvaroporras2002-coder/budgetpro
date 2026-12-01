import { amount, button, empty, esc, figure, movementRow, section } from '../ui/components.js'
import { shortDate } from '../domain/calendar.js'

const types = { all: 'Todos', income: 'Ingresos', expense: 'Gastos', payment: 'Pagos', saving: 'Aportes', plan: 'Planes' }

export function activityScreen(model, state, filter) {
  const { currency, period } = model
  const plan = state.plans[period.start]
  const movements = [
    ...model.transactions.map(item => ({ item, type: item.type, filter: item.commitmentId || item.debtId ? 'payment' : item.type })),
    ...model.income.map(item => ({ item, type: 'income', filter: 'income' })),
    ...model.extras.map(item => ({ item, type: 'extra', filter: 'income' })),
    ...(plan ? [{ item: { ...plan, id: period.start }, type: 'plan', filter: 'plan' }] : []),
  ].reverse().sort((a, b) => b.item.date.localeCompare(a.item.date))
  const items = movements.filter(item => filter === 'all' || item.filter === filter)
  const categories = model.categories.filter(category => category.planned || category.actual)
  const removed = [...model.spendingByCategory.entries()].filter(([id]) => !model.categories.some(category => category.id === id))
  return `<div class="plan-overview">
      ${figure('Ingresos recibidos', model.received, currency)}
      ${figure('Gastos', model.expenses, currency)}
      ${figure('Ahorro registrado', model.saved, currency)}
    </div>
    ${section('Movimientos',
      `<div class="filters" aria-label="Filtrar movimientos">${Object.entries(types).map(([key, title]) =>
        `<button type="button" class="chip" aria-pressed="${key === filter}" data-action="filter" data-id="${key}">${title}</button>`).join('')}</div>
      ${items.length ? `<div class="item-list">${items.map(({ item, type }, index) => {
        const previous = items[index - 1]
        return (previous?.item.date !== item.date ? `<div class="date-group">${esc(shortDate(item.date))}</div>` : '') +
          movementRow(item, type)
      }).join('')}</div>` : empty('activity', 'No hay movimientos con este filtro.', button('Registrar gasto', 'movement', { className: 'subtle' }))}`)}
    ${section('Balance por categoría', categories.length || removed.length ? `<div class="figures">${categories.map(category => {
      const balance = category.planned - category.actual
      return `<div class="figure"><span>${esc(category.name)}<small>${balance < 0 ? 'Exceso' : 'Quedó disponible'}</small></span>
        ${amount(Math.abs(balance), currency, balance < 0 ? 'deficit' : '')}</div>`
    }).join('')}${removed.map(([, item]) => figure(item.name + ' · Gasto registrado', item.total, currency)).join('')}</div>` :
      empty('plan', 'El resumen aparece al planificar o registrar movimientos.'))}`
}
