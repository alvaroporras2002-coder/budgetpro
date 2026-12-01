import { amount, button, empty, esc, figure, icon, movementRow, nextPayText, row, section } from '../ui/components.js'

export function todayScreen(model) {
  const { currency, available, period } = model
  const upcoming = model.commitments.filter(item => item.pending > 0 || (model.missingConversion && item.amount.currency !== currency && item.pendingInOriginal))
  const moves = model.transactions.slice().reverse().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5)
  return `<section class="balance-panel" aria-label="Saldo del período">
    <div class="balance-content">
      <button type="button" class="balance-trigger" data-action="breakdown">
        <span class="balance-caption">Disponible hasta el próximo cobro ${icon('info')}</span>
        ${amount(available, currency, 'hero-amount' + (available < 0 ? ' deficit' : ''))}
      </button>
      <div class="balance-meta">${icon('calendar')} <span>${esc(nextPayText(period))}</span></div>
      <div class="balance-actions">${button('Gasto', 'movement', { className: 'primary', symbol: 'plus' })}
        ${button(model.income.length ? 'Ver ingreso' : 'Registrar ingreso', 'income', { className: 'subtle' })}</div>
    </div>
    <div class="balance-photo" aria-hidden="true"></div>
    </section>
    <div class="today-totals">
      ${figure('Ingresos recibidos', model.received, currency)}
      ${figure('Gastos registrados', model.expenses, currency)}
      ${figure('Compromisos pendientes', model.reserved, currency)}
    </div>
    <div class="today-columns">
      ${section('Próximos compromisos', upcoming.length ? `<div class="item-list">${upcoming.map(item => row({
        symbol: item.icon, title: item.name, subtitle: item.reason, action: 'commitment', id: item.id,
        right: model.missingConversion && item.amount.currency !== currency ? amount(item.pendingInOriginal, item.amount.currency) : amount(item.pending, currency),
      })).join('')}</div>` : empty('calendar', 'No hay compromisos pendientes en este período.', button('Ver plan', 'nav', { id: 'plan', className: 'subtle' })))}
      ${section('Movimientos recientes', moves.length ? `<div class="item-list">${moves.map(item => movementRow(item)).join('')}</div>` :
        empty('receipt', 'Todavía no hay gastos ni aportes.'), button('Ver actividad', 'nav', { className: 'subtle', id: 'activity' }))}
    </div>`
}
