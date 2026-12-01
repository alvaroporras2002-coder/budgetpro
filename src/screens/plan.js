import { amount, button, details, empty, esc, figure, icon, section } from '../ui/components.js'

export function planScreen(model, state) {
  const { currency, categories, period } = model
  const categoryRows = categories.map(category => {
    const { id, name, planned, actual, percentage, review, mode } = category
    const balance = planned - actual
    const status = review === 'setaside' ? 'Apartada' : review === 'reviewed' ? 'Revisada' : ''
    const modeLabel = mode === 'auto' ? 'Automática · ' + percentage.toLocaleString('es-CR', { maximumFractionDigits: 1 }) + ' %' :
      mode === 'fixed' ? 'Fija' : 'Pausada'
    return `<button type="button" class="category-row" data-action="category" data-id="${esc(id)}">
      <span class="category-name"><span class="row-icon">${icon(category.icon)}</span><span><strong>${esc(name)}</strong>
        <small>${esc(modeLabel)}${status ? ' · ' + status : ''}</small></span></span>
      <span class="category-metric"><small>Previsto</small>${amount(planned, currency)}</span>
      <span class="category-metric"><small>Real</small>${amount(actual, currency)}</span>
      <span class="category-metric"><small>${balance < 0 ? 'Exceso' : 'Saldo'}</small>${amount(Math.abs(balance), currency, balance < 0 ? 'deficit' : '')}</span>
    </button>`
  }).join('')
  const saved = state.plans[period.start]
  return `<div class="plan-overview">
      ${figure('Ingreso del plan', model.projectedIncome, currency)}
      ${figure('Sin asignar', model.unassigned, currency)}
      ${figure('Faltante', model.shortfall, currency, model.shortfall ? 'deficit' : '')}
    </div>
    ${section('Categorías', categories.length ? `<div class="item-list">${categoryRows}</div>` : empty('tag', 'Aún no hay categorías.'),
      `<div class="actions">
        ${button('Gasto fijo', 'new-fixed', { symbol: 'plus', className: 'secondary' })}
        ${button('Categoría', 'category-editor', { className: 'subtle' })}</div>`)}
    <div class="actions plan-actions">${button(saved ? 'Actualizar plan guardado' : 'Guardar plan', 'save-plan', { className: 'primary' })}
      ${button('Reutilizar en el próximo cobro', 'reuse-plan', { className: 'secondary' })}</div>
    ${section('Organiza tu plan', `<div class="plan-tools">
      ${button('Deudas', 'debts', { className: 'tool-button', symbol: 'debt' })}
      ${button('Ingresos extra', 'extras', { className: 'tool-button', symbol: 'wallet' })}
      ${details('Resumen de reservas', `<div class="figures">
        ${figure('Gastos fijos', model.plannedFixed, currency)}
        ${figure('Deuda prevista', model.plannedDebt, currency)}
        ${figure('Ahorro previsto', model.plannedSaving, currency)}
      </div>`, 'plan')}
      ${button('Inversión y consejos', 'investment', { className: 'tool-button', symbol: 'chart' })}
    </div>`)}`
}
