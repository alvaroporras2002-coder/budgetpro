import { newId } from '../domain/data.js'
import { milestones } from '../domain/milestones.js'
import { goalProgress } from '../domain/budget.js'
import { longDate } from '../domain/calendar.js'
import { money, convert } from '../domain/money.js'
import { goalColors } from '../domain/storage.js'
import { button, currencyOptions, dateField, esc, field, figure, moneyField, original, row } from '../ui/components.js'
import { amountValue, currencyValue, dateValue, deleteButton, FieldError, remove, requiredText, selectOptions, upsert } from '../ui/forms.js'
import { budgetActions } from './budget-dialogs.js'

function goal(ctx, id) {
  const item = ctx.state.goals.find(value => value.id === id)
  if (!item) return
  const progress = goalProgress(item, ctx.state)
  const eligible = ctx.state.transactions.filter(tx => tx.type === 'saving' && !tx.goalId)
  const moves = ctx.state.transactions.filter(tx => tx.goalId === id).slice().sort((a, b) => b.date.localeCompare(a.date))
  ctx.open(item.name, `<div class="figures">
    ${figure('Meta', item.target.minor, progress.currency)}
    ${figure('Ahorrado', progress.total, progress.currency)}
    ${figure('Pendiente', progress.remaining, progress.currency)}
    ${progress.contribution === null ? '' : figure('Aporte mensual sugerido', progress.contribution, progress.currency)}
  </div>
  <progress class="goal-${esc(item.color)}" value="${progress.ratio}" max="1" aria-label="Avance de la meta"></progress>
  <ol class="goal-milestones" aria-label="Logros de esta meta">${milestones.map(percent =>
    `<li data-earned="${progress.ratio * 100 >= percent}">${percent} %<span class="visually-hidden">
      ${progress.ratio * 100 >= percent ? ' alcanzado' : ' pendiente'}</span></li>`).join('')}</ol>
  ${item.deadline ? `<p class="hint">Fecha objetivo · ${esc(longDate(item.deadline))}</p>` : ''}
  ${progress.missingConversion ? '<p class="inline-alert">Agrega un tipo de cambio para incluir aportes en otra moneda.</p>' : ''}
  <div class="actions">${button('Aporte', 'goal-contribution', { id, className: 'primary', symbol: 'plus' })}
    ${button('Editar meta', 'goal-editor', { id, symbol: 'edit' })}${eligible.length ?
      button('Vincular ahorro existente', 'goal-link', { id }) : ''}</div>
  ${moves.length ? `<h3>Aportes registrados</h3><div class="item-list">${moves.map(tx => row({
    symbol: 'target', title: longDate(tx.date), action: 'movement', id: tx.id, right: original(tx.amount),
  })).join('')}</div>` : ''}`)
}

function goalEditor(ctx, id) {
  const item = ctx.state.goals.find(value => value.id === id)
  ctx.open(item ? 'Editar meta' : 'Nueva meta', `<div class="stack">
    ${field('Nombre', 'name', item?.name, 'maxlength="100" required data-first')}
    <label>Moneda<select name="currency">${currencyOptions(item?.target.currency || ctx.state.settings.currency)}</select></label>
    <div class="field-grid">${moneyField('Monto objetivo', 'target', item?.target || '', { required: true })}
      ${moneyField('Ahorro inicial', 'initial', item?.initial || '')}</div>
    ${dateField('Fecha objetivo (opcional)', 'deadline', item?.deadline || '')}
    <div class="field-grid"><label>Color<select name="color">${selectOptions(goalColors.map((value, index) =>
      [value, ['Esmeralda', 'Oliva', 'Petróleo', 'Dorado'][index]]), item?.color || 'clay')}</select></label>
    <label>Icono<select name="icon">${selectOptions([['target', 'Meta'], ['home', 'Hogar'], ['heart', 'Bienestar'],
      ['plane', 'Viaje'], ['bag', 'Compra']], item?.icon || 'target')}</select></label></div>
  </div>`, { submit: fields => {
    const currency = currencyValue(fields)
    const goalId = item?.id || newId()
    const record = {
      id: goalId, name: requiredText(fields, 'name'), target: money(amountValue(fields, 'target'), currency),
      initial: money(amountValue(fields, 'initial', { optional: true, zero: true }) || 0, currency),
      deadline: fields.get('deadline') ? dateValue(fields, 'deadline') : null,
      color: fields.get('color'), icon: fields.get('icon'),
    }
    return ctx.commit(draft => upsert(draft.goals, record), 'Meta guardada.') && (() => goal(ctx, goalId))
  }, footer: item ? deleteButton(id, 'delete-goal') : '' })
}

function link(ctx, id) {
  const item = ctx.state.goals.find(value => value.id === id)
  if (!item) return
  const available = ctx.state.transactions.filter(tx => tx.type === 'saving' && !tx.goalId)
  ctx.open('Vincular ahorro', `<p class="hint">Selecciona un aporte ya registrado para incluirlo en ${esc(item.name)}.</p>
    <div class="item-list">${available.map(tx => row({
      symbol: 'target', title: tx.label, subtitle: longDate(tx.date), right: original(tx.amount), action: 'link-saving', id: id + ':' + tx.id,
    })).join('')}</div>`)
}

export const goalActions = {
  goal, 'goal-editor': goalEditor, 'goal-link': link,
  'goal-contribution': (ctx, id) => budgetActions.movement(ctx, '', { goal: ctx.state.goals.find(item => item.id === id),
    afterSave: () => goal(ctx, id) }),
  'link-saving': (ctx, key) => {
    const [id, txId] = key.split(':')
    const item = ctx.state.goals.find(value => value.id === id)
    const tx = ctx.state.transactions.find(value => value.id === txId && value.type === 'saving' && !value.goalId)
    if (!item || !tx) return
    if (convert(tx.amount.minor, tx.amount.currency, item.target.currency, ctx.state.settings.rate) === null) {
      ctx.notify('Configura un tipo de cambio para vincular este aporte.', { error: true })
      return
    }
    if (ctx.commit(draft => { draft.transactions.find(value => value.id === txId).goalId = id },
      'Ahorro vinculado.', { undo: true })) goal(ctx, id)
  },
  'delete-goal': (ctx, id) => ctx.confirm('Eliminar meta', 'Los aportes registrados seguirán en Actividad.',
    () => ctx.commit(draft => {
      remove(draft.goals, id)
      draft.transactions.filter(item => item.goalId === id).forEach(item => { item.goalId = null })
    }, 'Meta eliminada.', { undo: true })),
}
