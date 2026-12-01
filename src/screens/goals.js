import { lastMilestone } from '../domain/milestones.js'
import { goalProgress } from '../domain/budget.js'
import { convert, formatted } from '../domain/money.js'
import { amount, button, empty, esc, figure, icon, section } from '../ui/components.js'

export function goalsScreen(state) {
  const goals = state.goals.map(goal => ({ goal, ...goalProgress(goal, state) }))
  const display = state.settings.currency
  const totals = new Map()
  for (const item of goals) {
    const convertedTarget = convert(item.goal.target.minor, item.currency, display, state.settings.rate)
    const currency = convertedTarget ? display : item.currency
    const total = totals.get(currency) ?? { saved: 0, target: 0 }
    total.saved += convert(item.total, item.currency, currency, state.settings.rate)
    total.target += convert(item.goal.target.minor, item.currency, currency, state.settings.rate)
    totals.set(currency, total)
  }
  const summaries = [...totals].map(([currency, total]) => {
    const ratio = Math.max(0, Math.min(100, Math.round(total.saved / total.target * 100)))
    return `<div class="goal-overview"><div><span class="muted">${totals.size > 1 ? 'Ahorro en ' + currency : 'Ahorro en metas'}</span>
      <strong>${amount(total.saved, currency)}</strong></div><span>${ratio} %</span>
      <progress value="${ratio}" max="100" aria-label="Progreso general en ${currency}"></progress></div>`
  }).join('')
  return `${summaries}${section(goals.length ? 'Tus metas · ' + goals.length : 'Tus metas', goals.length ?
    `<div class="goal-list">${goals.map(({ goal, total, remaining, contribution, ratio, currency }) => `<button type="button"
      class="goal-row goal-${esc(goal.color)}" data-action="goal" data-id="${esc(goal.id)}">
      <span class="goal-row-title"><span class="row-icon">${icon(goal.icon)}</span><strong>${esc(goal.name)}</strong>
        <span>${Math.round(ratio * 100)} %</span></span>
      <progress value="${ratio}" max="1" aria-label="Avance de ${esc(goal.name)}"></progress>
      ${ratio >= .25 ? `<span class="goal-achievement" data-achievement="${lastMilestone(ratio)}">
        ${icon('trophy')}${ratio >= 1 ? 'Meta alcanzada' : 'Logro del ' + lastMilestone(ratio) + ' %'}</span>` : ''}
      ${figure('Ahorrado de ' + formatted(goal.target.minor, currency), total, currency)}
      ${figure('Pendiente', remaining, currency)}
      ${contribution === null ? '' : figure('Aporte mensual sugerido', contribution, currency)}
      </button>`).join('')}</div>` :
    `<div class="goal-empty">${empty('target', 'Crea una meta para llevar un registro de tu ahorro.')}<div class="goal-photo" aria-hidden="true"></div></div>`, button('Meta', 'goal-editor', { className: 'primary', symbol: 'plus' }))}`
}
