import { copyData, newId } from '../domain/data.js'
import { budget, debtBalance, extraAllocation, extraRules } from '../domain/budget.js'
import { longDate, periodFor, periodLabel, today, validDate } from '../domain/calendar.js'
import { money, parseMinor } from '../domain/money.js'
import { debtProjection, investment } from '../domain/simulate.js'
import { amount, button, currencyOptions, dateField, empty, esc, field, figure, icon, moneyField, original, row } from '../ui/components.js'
import { amountValue, currencyValue, dateFeedback, dateValue, defaultDate, deleteButton, dueField, dueValue, FieldError, inputMoney, remove, requiredText, selectOptions, upsert } from '../ui/forms.js'
import { budgetActions } from './budget-dialogs.js'

const modes = [['fixed', 'Fija'], ['auto', 'Automática por prioridad'], ['paused', 'Pausada']]
const categoryIcons = [['tag', 'Etiqueta'], ['home', 'Vivienda'], ['food', 'Alimentación'], ['car', 'Transporte'],
  ['bolt', 'Servicios'], ['coffee', 'Ocio'], ['debt', 'Deuda'], ['target', 'Ahorro'], ['bag', 'Compras'], ['heart', 'Salud'], ['plane', 'Viajes']]

function category(ctx, id) {
  const model = ctx.model
  const item = model.categories.find(entry => entry.id === id)
  if (!item) return
  const commitments = model.commitments.filter(entry => entry.categoryId === id)
  const balance = item.planned - item.actual
  ctx.open(item.name, `<div class="figures">
    ${figure('Monto previsto', item.planned, model.currency)}
    ${figure(item.savings ? 'Ahorro registrado' : 'Gasto registrado', item.actual, model.currency)}
    ${figure(balance < 0 ? 'Exceso' : 'Saldo de la categoría', Math.abs(balance), model.currency, balance < 0 ? 'deficit' : '')}
  </div>
  ${commitments.length ? `<h3>Compromisos vinculados</h3><div class="item-list">${commitments.map(entry => row({
    symbol: entry.icon, title: entry.name, subtitle: entry.reason, action: 'commitment', id: entry.id, right: amount(entry.pending, model.currency),
  })).join('')}</div>` : ''}
  <div class="actions">
    ${button(item.savings ? 'Registrar ahorro' : 'Registrar gasto', 'category-spend', { id, className: 'primary', symbol: 'plus' })}
    ${button('Editar categoría', 'category-editor', { id, symbol: 'edit' })}
  </div>
  <div class="actions review-actions" aria-label="Estado de revisión">
    <button type="button" class="chip" data-action="reviewed" data-id="${esc(id)}" aria-pressed="${item.review === 'reviewed'}">Revisada</button>
    <button type="button" class="chip" data-action="setaside" data-id="${esc(id)}" aria-pressed="${item.review === 'setaside'}">Apartada</button>
  </div>`)
}

function categoryEditor(ctx, id) {
  const existing = ctx.model.categories.find(item => item.id === id)
  const categoryId = id || newId()
  const start = ctx.period.start
  const state = ctx.state
  const { currency } = state.settings
  ctx.open(existing ? 'Editar categoría' : 'Nueva categoría', `<div class="stack">
    ${field('Nombre', 'name', existing?.name, 'maxlength="100" required data-first')}
    <label>Modo<select name="mode">${selectOptions(modes, existing?.mode || 'auto')}</select></label>
    <div class="stack" data-fixed>
      <div class="money-grid">${moneyField('Importe mensual', 'amount', existing?.amount || '')}
      <label>Moneda<select name="currency">${currencyOptions(existing?.amount?.currency || currency)}</select></label></div>
      ${dueField(existing?.due)}
    </div>
    <div class="stack" data-auto>
      ${field('Prioridad (1 a 100)', 'weight', existing?.weight ?? 3, 'type="number" min="1" max="100" step="1"')}
      <div class="figures live-preview" data-priority-preview aria-live="polite"></div>
    </div>
    <label>Icono<select name="icon">${selectOptions(categoryIcons, existing?.icon || 'tag')}</select></label>
    ${existing?.id === 'savings' ? '' : `<label class="check-label"><input type="checkbox" name="savings"${existing?.savings ? ' checked' : ''}>
    Proporción destinada a ahorro</label>`}
    </div>`, {
    init: form => {
      const update = () => {
        const mode = form.elements.mode.value
        form.querySelector('[data-fixed]').hidden = mode !== 'fixed'
        form.querySelector('[data-auto]').hidden = mode !== 'auto'
        form.elements.weight.disabled = mode !== 'auto'
        if (mode !== 'auto') return
        const weight = Number(form.elements.weight.value)
        const region = form.querySelector('[data-priority-preview]')
        if (!Number.isInteger(weight) || weight < 1 || weight > 100) {
          region.textContent = 'Elige una prioridad entre 1 y 100.'
          return
        }
        const categories = ctx.model.categories.map(({ id, name, icon, mode, amount, due, weight, savings }) =>
          ({ id, name, icon, mode, amount, due, weight, savings }))
        upsert(categories, { ...existing, id: categoryId, name: form.elements.name.value || 'Esta categoría',
          icon: form.elements.icon.value, mode, weight })
        const model = budget({ ...state, drafts: { ...state.drafts, [start]: categories } }, ctx.period)
        region.innerHTML = model.categories.filter(entry => entry.mode === 'auto').map(entry =>
          figure(entry.name + ' · ' + entry.percentage.toLocaleString('es-CR', { maximumFractionDigits: 1 }) + ' %', entry.planned, currency)).join('')
      }
      update()
      form.addEventListener('input', update)
      form.addEventListener('change', update)
    },
    submit: fields => {
      const name = requiredText(fields, 'name')
      const mode = fields.get('mode')
      const weight = mode === 'auto' ? Number(fields.get('weight')) : existing?.weight ?? 3
      if (!Number.isInteger(weight) || weight < 1 || weight > 100) throw new FieldError('Elige una prioridad entre 1 y 100.', 'weight')
      const item = {
        id: categoryId, name, mode, icon: fields.get('icon'), weight, savings: existing?.id === 'savings' || fields.has('savings'),
        amount: mode === 'fixed' ? inputMoney(fields, 'amount', currencyValue(fields), { zero: true, optional: true }) : existing?.amount ?? null,
        due: mode === 'fixed' ? dueValue(fields) : existing?.due ?? null,
      }
      return ctx.commit(draft => {
        upsert(draft.categories, item)
        if (draft.drafts[start] || draft.plans[start]) {
          if (!draft.drafts[start]) draft.drafts[start] = copyData(draft.plans[start].categories)
          upsert(draft.drafts[start], item)
        }
      }, 'Categoría guardada.')
    }, footer: existing ? deleteButton(id, 'delete-category') : '',
  })
}

function debtList(ctx) {
  const { debts, transactions } = ctx.state
  ctx.open('Deudas', `<div class="actions">${button('Deuda', 'debt-editor', { symbol: 'plus', className: 'primary' })}
    ${debts.length ? button('Simular abono', 'debt-simulator', { symbol: 'chart' }) : ''}</div>
    ${debts.length ? `<div class="item-list">${debts.map(debt => {
      const balance = debtBalance(debt, transactions)
      return row({ symbol: 'debt', title: debt.name, subtitle: debt.paused ? 'Pausada' : balance === 0 ? 'Pagada' : 'Activa',
        action: 'debt-detail', id: debt.id, right: balance === null ? icon('right') : amount(balance, debt.currency) })
    }).join('')}</div>` : empty('debt', 'Todavía no hay deudas registradas.')}`)
}

function debtDetail(ctx, id) {
  const debt = ctx.state.debts.find(item => item.id === id)
  if (!debt) return
  const current = debtBalance(debt, ctx.state.transactions)
  const { model } = ctx
  const commitments = model.commitments.filter(item => item.debtId === id)
  ctx.open(debt.name, `<div class="figures">
    ${current === null ? '' : figure('Saldo pendiente', current, debt.currency)}
    ${debt.payment ? figure('Cuota mensual', debt.payment.minor, debt.currency) : ''}
    <div class="figure"><span>Tasa anual</span><strong>${debt.apr == null ? 'Sin indicar' : esc(debt.apr) + ' %'}</strong></div>
    ${debt.term ? `<div class="figure"><span>Plazo indicado</span><strong>${debt.term} meses</strong></div>` : ''}
    ${figure('Reserva de este período', commitments.reduce((sum, item) => sum + item.pending, 0), model.currency)}
  </div>
  ${commitments.length ? `<div class="item-list">${commitments.map(item => row({
    symbol: 'calendar', title: item.reason, right: amount(item.pending, model.currency), action: 'commitment', id: item.id,
  })).join('')}</div>` : ''}
  <div class="actions">${button('Editar deuda', 'debt-editor', { id, symbol: 'edit' })}
    ${button(commitments.length === 1 && commitments[0].pendingInOriginal ? 'Pagar cuota reservada' : 'Registrar otro pago',
      commitments.length === 1 && commitments[0].pendingInOriginal ? 'pay-commitment' : 'pay-debt', {
        id: commitments.length === 1 && commitments[0].pendingInOriginal ? commitments[0].id : id,
        className: 'primary', symbol: 'plus',
      })}
  </div>`)
}

function debtEditor(ctx, id) {
  const { state } = ctx
  const item = state.debts.find(entry => entry.id === id)
  const currency = item?.currency || state.settings.currency
  const current = item ? debtBalance(item, state.transactions) : null
  const priorPayments = state.transactions.filter(tx => tx.debtId === id && tx.principal)
  ctx.open(item ? 'Editar deuda' : 'Nueva deuda', `<div class="stack">
    ${field('Nombre', 'name', item?.name, 'maxlength="100" required data-first')}
    <label>Moneda<select name="currency">${currencyOptions(currency, priorPayments.length ? [currency] : undefined)}</select></label>
    <div class="field-grid">${moneyField('Cuota mensual', 'payment', item?.payment || '')}
      ${moneyField('Saldo pendiente', 'balance', current === null ? '' : money(current, currency))}</div>
    <div class="field-grid">${field('Tasa anual (%)', 'apr', item?.apr, 'type="number" min="0" max="1000" step="any" placeholder="Ej. 18"')}
      ${field('Plazo en meses (opcional)', 'term', item?.term, 'type="number" min="1" max="600" step="1"')}</div>
    ${dueField(item?.due)}
    <label class="check-label"><input type="checkbox" name="paused"${item?.paused ? ' checked' : ''}>Pausar reservas</label>
  </div>`, { submit: fields => {
    const currency = currencyValue(fields)
    const balance = amountValue(fields, 'balance', { optional: true, zero: true })
    const paidPrincipal = priorPayments.reduce((sum, tx) => sum + tx.principal.minor, 0)
    const data = {
      id: item?.id || newId(), name: requiredText(fields, 'name'), currency,
      payment: inputMoney(fields, 'payment', currency, { optional: true, zero: true }),
      balance: balance === null ? null : money(balance + paidPrincipal, currency),
      apr: fields.get('apr') === '' ? null : Number(fields.get('apr')),
      term: fields.get('term') === '' ? null : Number(fields.get('term')), due: dueValue(fields), paused: fields.has('paused'),
    }
    return ctx.commit(draft => upsert(draft.debts, data), 'Deuda guardada.') && (() => debtList(ctx))
  }, footer: item ? deleteButton(id, 'delete-debt') : '' })
}

function debtSimulator(ctx) {
  const debts = ctx.model.activeDebts
  const currencies = [...new Set(debts.map(item => item.currency))]
  ctx.open('Simulador de deuda', currencies.length ? `<div class="stack">
    <p class="hint">Comparación con cuotas y tasas constantes. El abono se aplica cada mes.</p>
    <label>Moneda de las deudas<select name="currency">${currencyOptions(currencies[0], currencies)}</select></label>
    ${moneyField('Abono adicional mensual', 'extra', '0')}
    <label>Estrategia<select name="method"><option value="avalanche">Avalancha · tasa más alta</option>
      <option value="snowball">Bola de nieve · saldo más pequeño</option></select></label>
    <div data-debt-result aria-live="polite"></div>
    </div>` : empty('debt', 'Agrega una deuda activa para simular un abono.'), {
    init: form => {
      if (!currencies.length) return
      const paint = () => {
        const currency = form.elements.currency.value
        const extra = parseMinor(form.elements.extra.value || '0')
        const method = form.elements.method.value
        const target = form.querySelector('[data-debt-result]')
        if (extra === null) {
          target.textContent = 'Ingresa un abono válido.'
          return
        }
        const loans = debts.filter(debt => debt.currency === currency).map(debt => ({
          balance: debtBalance(debt, ctx.state.transactions), payment: debt.payment?.minor, apr: debt.apr,
        }))
        const display = (label, result) => `<div class="result-block"><h3>${label}</h3>${{
          missing: '<p>Completa el saldo, la cuota y la tasa de cada deuda.</p>',
          interest: '<p>Los pagos no cubren los intereses de una o más deudas.</p>',
          horizon: '<p>El plazo supera los 600 meses calculables.</p>',
          paid: `<div class="figures"><div class="figure"><span>Plazo</span><strong>${result.months} meses</strong></div>
            ${figure('Intereses estimados', result.interest || 0, currency)}</div>`,
        }[result.status]}</div>`
        target.innerHTML = display('Sin abono adicional', debtProjection(loans, 0, method)) +
          display('Con abono adicional', debtProjection(loans, extra, method))
      }
      paint()
      form.addEventListener('input', paint)
      form.addEventListener('change', paint)
    },
  })
}

function extras(ctx) {
  const model = ctx.model
  ctx.open('Ingresos extra', `<div class="actions">${button('Ingreso extra', 'extra-editor', { symbol: 'plus', className: 'primary' })}</div>
    ${model.extras.length ? `<div class="item-list">${model.extras.map(item => row({
      symbol: 'wallet', title: item.name, subtitle: (item.mode === 'split' ? extraRules[item.rule] : 'Sumado al período') +
        (item.date > today() ? ' · Previsto' : ''), action: 'extra-detail', id: item.id, right: original(item.amount),
    })).join('')}</div>` : empty('wallet', 'No hay ingresos extra en este período.')}`)
}

const splitLabels = { shortfall: 'Cubrir faltantes', saving: 'Ahorro o respaldo', debt: 'Deuda', flexible: 'Uso flexible' }
function splitFigures(split, currency) {
  return `<div class="figures">${Object.entries(splitLabels).map(([key, title]) => figure(title, split[key], currency)).join('')}</div>`
}

function extraEditor(ctx, id) {
  const entry = ctx.state.extras.find(item => item.id === id)
  const date = entry?.date || (today() < ctx.period.start ? ctx.period.start : defaultDate(ctx.period))
  const state = ctx.state
  const withoutCurrent = { ...state, extras: state.extras.filter(item => item.id !== id) }
  const allocationFor = (minor, currency, rule, date) => {
    const target = periodFor(state.settings.schedule, date)
    const before = budget(withoutCurrent, target, { currency })
    return extraAllocation(minor, rule, before.activeDebts.length > 0, before.commitmentShortfall)
  }
  ctx.open(entry ? 'Editar ingreso extra' : 'Nuevo ingreso extra', `<div class="stack">
    ${field('Concepto', 'name', entry?.name, 'maxlength="100" required')}
    <div class="money-grid">${moneyField('Monto', 'amount', entry?.amount || '', { required: true, first: true })}
    <label>Moneda<select name="currency">${currencyOptions(entry?.amount.currency || ctx.model.currency)}</select></label></div>
    ${dateField('Fecha del ingreso', 'date', date, 'required')}<p class="hint date-feedback" data-date-feedback></p>
    <label>Destino<select name="mode">${selectOptions([['period', 'Sumar al plan del período'], ['split', 'Reparto separado']], entry?.mode || 'period')}</select></label>
    <div class="stack" data-extra-split><label>Regla de reparto<select name="rule">${selectOptions(Object.entries(extraRules), entry?.rule || 'smart')}</select></label>
      <p class="hint" data-extra-rule></p><div data-extra-preview aria-live="polite"></div></div>
    </div>`, { init: form => {
    dateFeedback(form, ctx)
    const update = () => {
      form.querySelector('[data-extra-split]').hidden = form.elements.mode.value !== 'split'
      const currency = form.elements.currency.value
      const minor = parseMinor(form.elements.amount.value)
      const date = form.elements.date.value
      const activeDebt = ctx.model.activeDebts.length > 0
      form.querySelector('[data-extra-rule]').textContent = {
        smart: 'Cubre compromisos primero. Del resto, ' + (activeDebt ? '40 % ahorro, 30 % deuda y 30 % uso flexible.' : '60 % ahorro y 40 % uso flexible.'),
        wealth: '70 % ahorro y 30 % uso flexible.',
        debt: activeDebt ? '75 % deuda y 25 % respaldo.' : '100 % ahorro sin deudas activas.',
      }[form.elements.rule.value]
      form.querySelector('[data-extra-preview]').innerHTML = minor && validDate(date) ?
        splitFigures(allocationFor(minor, currency, form.elements.rule.value, date), currency) : ''
    }
    update()
    form.addEventListener('input', update)
    form.addEventListener('change', update)
  }, submit: fields => {
    const date = dateValue(fields, 'date')
    const minor = amountValue(fields, 'amount')
    const currency = currencyValue(fields)
    const mode = fields.get('mode')
    const rule = fields.get('rule')
    const value = { id: entry?.id || newId(), date, name: requiredText(fields, 'name'),
      amount: money(minor, currency), mode, rule, allocation: mode === 'split' ? allocationFor(minor, currency, rule, date) : null }
    const saved = ctx.commit(draft => upsert(draft.extras, value), 'Ingreso extra guardado.', { undo: true })
    if (saved && date >= ctx.period.start && date < ctx.period.next) return () => extraDetail(ctx, value.id)
    return saved
  } })
}

function extraDetail(ctx, id) {
  const item = ctx.state.extras.find(entry => entry.id === id)
  if (!item) return
  const debtOptions = ctx.model.activeDebts
  ctx.open(item.name, `
    <p class="hint">${esc(longDate(item.date))}${item.date > today() ? ' · Previsto' : ''}</p>
    ${figure('Ingreso extra', item.amount.minor, item.amount.currency)}
    ${item.mode === 'split' ? `<h3>Reparto ${esc(extraRules[item.rule])}</h3>${splitFigures(item.allocation, item.amount.currency)}` :
      '<p class="hint">Sumado al ingreso del período.</p>'}
    ${item.allocation?.debt && debtOptions.length && item.date <= today() ?
      `<div class="stack"><label>Deuda para el abono<select name="extraDebt">${selectOptions(debtOptions.map(debt => [debt.id, debt.name]))}</select></label>
      ${button('Registrar abono con este extra', 'pay-extra', { id, symbol: 'plus' })}</div>` : ''}
    <div class="actions">${button('Editar ingreso extra', 'extra-editor', { id, symbol: 'edit' })}${deleteButton(id, 'delete-extra')}</div>`)
}

function applyReview(ctx, id, status) {
  const start = ctx.period.start
  if (ctx.commit(draft => {
    const list = draft.reviews[start] || (draft.reviews[start] = {})
    if (list[id] === status) delete list[id]
    else list[id] = status
  }, 'Estado actualizado.')) category(ctx, id)
}

function planDetail(ctx) {
  const { model, state } = ctx
  const entry = state.plans[model.period.start]
  if (!entry) return
  const saved = entry.summary || budget({ ...state, drafts: { ...state.drafts, [model.period.start]: entry.categories } }, model.period)
  ctx.open('Plan guardado', `<p class="hint">Período del ${esc(periodLabel(model.period))} · Guardado el ${esc(longDate(entry.date))}</p>
    <div class="figures">${figure('Ingreso del plan', saved.projectedIncome, saved.currency)}
      ${saved.categories.map(category => figure(category.name, category.planned, saved.currency)).join('')}
      ${saved.shortfall ? figure('Faltante', saved.shortfall, saved.currency, 'deficit') : ''}
      ${saved.unassigned ? figure('Sin asignar', saved.unassigned, saved.currency) : ''}</div>
    <div class="actions">${button('Reutilizar en el próximo cobro', 'reuse-plan', { id: 'saved' })}${deleteButton(model.period.start, 'delete-plan')}</div>`)
}

export const planActions = {
  category, 'category-editor': categoryEditor,
  'category-spend': (ctx, id) => {
    const items = ctx.model.commitments.filter(entry => entry.categoryId === id && entry.pendingInOriginal > 0)
    budgetActions.movement(ctx, '', {
      category: ctx.model.categories.find(entry => entry.id === id),
      commitment: items.length === 1 ? items[0] : undefined,
      afterSave: () => category(ctx, id),
    })
  },
  reviewed: (ctx, id) => applyReview(ctx, id, 'reviewed'),
  setaside: (ctx, id) => applyReview(ctx, id, 'setaside'),
  'delete-category': (ctx, id) => ctx.confirm('Eliminar categoría', 'Los movimientos registrados seguirán en Actividad.',
    () => ctx.commit(draft => {
      remove(draft.categories, id)
      const start = ctx.period.start
      if (draft.plans[start] && !draft.drafts[start]) draft.drafts[start] = copyData(draft.plans[start].categories)
      if (draft.drafts[start]) remove(draft.drafts[start], id)
    }, 'Categoría eliminada.', { undo: true })),
  'save-plan': ctx => ctx.commit(draft => {
    const start = ctx.period.start
    const { currency, projectedIncome, unassigned, shortfall, categories } = ctx.model
    draft.plans[start] = {
      date: today(),
      categories: copyData(draft.drafts[start] || draft.plans[start]?.categories || draft.categories),
      summary: { currency, projectedIncome, unassigned, shortfall,
        categories: categories.map(({ id, name, planned }) => ({ id, name, planned })) },
    }
    delete draft.drafts[start]
  }, 'Plan guardado.'),
  'reuse-plan': (ctx, id) => {
    const period = ctx.period
    const copy = () => ctx.commit(draft => {
      const categories = id === 'saved' ? draft.plans[period.start]?.categories : draft.drafts[period.start] ||
        draft.plans[period.start]?.categories || draft.categories
      draft.drafts[period.next] = copyData(categories || draft.categories)
    }, 'Distribución copiada al próximo cobro.')
    if (ctx.state.drafts[period.next] || ctx.state.plans[period.next]) {
      ctx.confirm('Reutilizar distribución', 'Se actualizará el plan de trabajo del siguiente cobro.', copy, 'Actualizar distribución')
    } else copy()
  },
  'plan-detail': planDetail,
  'delete-plan': (ctx, id) => ctx.confirm('Eliminar plan guardado', 'El plan de trabajo seguirá disponible.',
    () => ctx.commit(draft => {
      if (!draft.drafts[id]) draft.drafts[id] = draft.plans[id].categories
      delete draft.plans[id]
    }, 'Plan guardado eliminado.', { undo: true })),
  debts: debtList, 'debt-detail': debtDetail, 'debt-editor': debtEditor, 'debt-simulator': debtSimulator,
  'pay-debt': (ctx, id) => budgetActions.movement(ctx, '', {
    debt: ctx.state.debts.find(debt => debt.id === id), afterSave: () => debtDetail(ctx, id),
  }),
  'delete-debt': (ctx, id) => ctx.confirm('Eliminar deuda', 'Los pagos ya registrados seguirán en Actividad.',
    () => ctx.commit(draft => remove(draft.debts, id), 'Deuda eliminada.', { undo: true })),
  extras, 'extra-editor': extraEditor, 'extra-detail': extraDetail,
  'delete-extra': (ctx, id) => ctx.confirm('Eliminar ingreso extra', 'Los pagos que hiciste con este extra seguirán en Actividad.',
    () => ctx.commit(draft => remove(draft.extras, id), 'Ingreso extra eliminado.', { undo: true })),
  'pay-extra': (ctx, id) => {
    const item = ctx.state.extras.find(entry => entry.id === id)
    const debt = ctx.state.debts.find(entry => entry.id === ctx.sheetForm.elements.extraDebt.value)
    if (item && debt) budgetActions.movement(ctx, '', { extra: item, debt, afterSave: () => extraDetail(ctx, id) })
  },
}

export function initInvestment(container, currency) {
  if (!container) return
  const form = document.createElement('form')
  form.className = 'stack'
  form.innerHTML = `<p class="hint">Escenarios hipotéticos con aporte al final de cada mes.</p>
    <div class="field-grid">${moneyField('Monto inicial', 'initial', '0')}${moneyField('Aporte mensual', 'monthly', '0')}</div>
    <label>Plazo<select name="years">${selectOptions([1, 3, 5, 10, 20].map(year => [year, year + (year === 1 ? ' año' : ' años')]), 5)}</select></label>
    <div class="figures simulation" data-results aria-live="polite"></div>`
  container.append(form)
  form.addEventListener('submit', event => event.preventDefault())
  const paint = () => {
    const results = form.querySelector('[data-results]')
    const initial = parseMinor(form.elements.initial.value || '0')
    const monthly = parseMinor(form.elements.monthly.value || '0')
    const years = Number(form.elements.years.value)
    if (initial === null || monthly === null) {
      results.textContent = 'Completa los montos con valores válidos.'
      return
    }
    results.innerHTML = [2, 5, 8].map(rate => {
      const result = investment(initial, monthly, years, rate)
      return `<div class="result-block"><h3>${rate} % anual</h3>
        ${figure('Aportes', result.contributions, currency)}${figure('Ganancia estimada', result.profit, currency)}
        ${figure('Total estimado', result.total, currency)}</div>`
    }).join('')
  }
  paint()
  form.addEventListener('input', paint)
  form.addEventListener('change', paint)
}
