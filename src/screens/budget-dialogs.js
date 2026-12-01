import { newId } from '../domain/data.js'
import { addDays, expenseFrequencies, longDate, monthOf, paydaysInMonth, planningPeriod, periodFor, periodLabel, scheduleForReceipt, schedules, today, validDate, withScheduleChange } from '../domain/calendar.js'
import { budget } from '../domain/budget.js'
import { convert, money, parseMinor } from '../domain/money.js'
import { amount, button, currencyOptions, dateField, details, esc, figure, icon, moneyField, nextPayText, original, row } from '../ui/components.js'
import { amountValue, currencyValue, dateFeedback, dateValue, defaultDate, deleteButton, FieldError, remove, requiredText, selectOptions, upsert } from '../ui/forms.js'

function breakdown(ctx) {
  const m = ctx.model
  const { currency } = m
  const commitments = m.commitments.filter(item => item.pending || (m.missingConversion && item.amount.currency !== currency && item.pendingInOriginal))
  const incomeAhead = m.projectedIncome - m.received
  ctx.open('Desglose del disponible', `<div class="figures">
    ${figure('Ingresos recibidos', m.received, currency)}
    ${figure('Gastos registrados', -m.expenses, currency)}
    ${figure('Ahorro registrado', -m.saved, currency)}
    ${figure('Reserva de compromisos', -m.reserved, currency)}
    ${figure('Ahorro pendiente de apartar', -m.pendingSaving, currency)}
    ${m.pendingExtraDebt ? figure('Reserva de extras para deuda', -m.pendingExtraDebt, currency) : ''}
    ${figure(m.available < 0 ? 'Déficit hasta el próximo cobro' : 'Disponible hasta el próximo cobro', m.available, currency, 'figure-total')}
    ${incomeAhead ? figure('Ingresos previstos por recibir', incomeAhead, currency, 'muted') : ''}
  </div>
  ${commitments.length ? `<h3>Reservas de este período</h3><div class="item-list">${commitments.map(item => row({
    symbol: item.icon, title: item.name, subtitle: item.reason, right: m.missingConversion && item.amount.currency !== currency ?
      amount(item.pendingInOriginal, item.amount.currency) : amount(item.pending, currency),
  })).join('')}</div>` : ''}
  ${m.missingConversion ? '<p class="hint">Agrega un tipo de cambio para incluir todas las monedas en el saldo.</p>' : ''}`)
}

function calendar(ctx) {
  const { period, state } = ctx
  const schedule = period.schedule || state.settings.schedule
  const dates = [...new Set([...paydaysInMonth(schedule, monthOf(period.start)), period.start])].sort()
  ctx.open('Calendario de cobros', `<div class="calendar-now"><span class="muted">Período seleccionado</span>
    <strong>${esc(periodLabel(period))}</strong><span>${esc(nextPayText(period))}</span></div>
    <div class="item-list">${dates.map(date => row({
      symbol: 'calendar', title: longDate(date), subtitle: date === period.start ? 'Seleccionado' : '',
      right: icon('right'), action: 'jump', id: date,
    })).join('')}</div>
    <div class="stack">${dateField('Ir a una fecha', 'jumpDate', period.start, 'required')}</div>`,
  { label: 'Ir al período', submit: fields => {
    const date = dateValue(fields, 'jumpDate')
    ctx.setDate(date)
  } })
}

function income(ctx, id) {
  const { state, model } = ctx
  const { period } = model
  const item = id ? state.incomes.find(entry => entry.id === id) : model.income.find(entry => entry.id === period.start) || model.income[0]
  const now = today()
  const current = now >= period.start && now < period.next
  const kind = item?.frequency || period.schedule.kind
  const visibleFrequencies = ['weekly', 'semi', 'monthly', 'every14', 'every15']
  const draftFor = (minor, currency, selected, received) => {
    const date = item?.date || period.start
    let settings = state.settings
    const shouldChange = current && selected !== period.schedule.kind
    if (shouldChange) settings = withScheduleChange(settings, scheduleForReceipt(period.schedule, selected, now), now)
    const effectiveDate = shouldChange ? now : date
    const updated = {
      id: effectiveDate, date: effectiveDate, amount: money(minor, currency),
      frequency: selected, received,
    }
    const incomes = state.incomes.filter(entry => entry.id !== item?.id)
    upsert(incomes, updated)
    return { settings, incomes }
  }
  ctx.open(item ? 'Editar cobro' : 'Registrar cobro', `<div class="stack">
    ${moneyField('¿Cuánto recibiste?', 'amount', item?.amount || '', { first: true, required: true })}
    <label>¿A qué corresponde este monto?<select name="frequency"${current ? '' : ' disabled'}>
      ${selectOptions(visibleFrequencies.map(key => [key, schedules[key]]), kind)}</select></label>
    ${details('Más opciones', `<div class="stack">
      <label>Moneda<select name="currency">${currencyOptions(item?.amount.currency || model.currency)}</select></label>
      <label>Estado<select name="received">${selectOptions([['yes', 'Recibido'], ['no', 'Previsto']],
        item ? (item.received ? 'yes' : 'no') : (period.start > now ? 'no' : 'yes'))}</select></label>
    </div>`)}
    <div class="pay-preview" data-pay-preview aria-live="polite"></div>
  </div>`, { label: 'Organizar mi pago',
    init: form => {
      const paint = () => {
        const value = parseMinor(form.elements.amount.value)
        const region = form.querySelector('[data-pay-preview]')
        if (!value) {
          region.textContent = ''
          return
        }
        const draft = draftFor(value, form.elements.currency.value, form.elements.frequency.value, form.elements.received.value === 'yes')
        const selected = planningPeriod(draft.settings, current ? now : period.start)
        const preview = budget({ ...state, ...draft }, selected)
        region.innerHTML = `<h3>Vista previa · ${esc(periodLabel(selected))}</h3><div class="figures">
          ${figure('Fijos y cuotas del período', preview.plannedFixed + preview.plannedDebt, preview.currency)}
          ${figure('Ahorro sugerido', preview.plannedSaving, preview.currency)}
          ${preview.categories.filter(category => category.mode === 'auto' && !category.savings && category.planned)
            .map(category => figure(category.name, category.planned, preview.currency)).join('')}
          ${preview.shortfall ? figure('Falta para compromisos y reservas', preview.shortfall, preview.currency, 'deficit') : ''}
        </div>${preview.missingConversion ? '<p class="hint">Agrega el tipo de cambio en Ajustes para calcular todas las categorías.</p>' : ''}`
      }
      paint()
      form.addEventListener('input', paint)
      form.addEventListener('change', paint)
    },
    submit: fields => {
      const value = amountValue(fields, 'amount')
      const selected = current ? fields.get('frequency') : kind
      if (!visibleFrequencies.includes(selected)) throw new FieldError('Elige una frecuencia.', 'frequency')
      const draft = draftFor(value, currencyValue(fields), selected, fields.get('received') === 'yes')
      return ctx.commit(state => {
        state.settings = { ...draft.settings, onboarded: true }
        state.incomes = draft.incomes
      }, 'Cobro guardado. Distribución actualizada.', { undo: true })
    }, footer: item ? deleteButton(item.id, 'delete-income') : '',
  })
}

function movement(ctx, id, source = {}) {
  const item = ctx.state.transactions.find(entry => entry.id === id)
  const { state, model } = ctx
  const goal = source.goal || state.goals.find(goal => goal.id === item?.goalId)
  const commitment = source.commitment || model.commitments.find(entry => entry.id === item?.commitmentId)
  const debtId = (item?.debtId || source.debt?.id || commitment?.debtId) ?? null
  const debt = state.debts.find(entry => entry.id === debtId)
  const extraId = item?.extraId || source.extra?.id || null
  const categoryId = item?.categoryId || commitment?.categoryId || source.category?.id || (goal ? 'savings' : debtId ? 'debt' : '')
  const currency = item?.amount.currency || source.prefill?.currency || commitment?.amount.currency || goal?.target.currency ||
    source.extra?.amount.currency || debt?.currency || model.currency
  const selection = new Map([...state.categories, ...model.categories].map(category => [category.id, category]))
  if (categoryId && !selection.has(categoryId)) {
    selection.set(categoryId, { id: categoryId, name: item?.label || (goal ? 'Ahorro' : 'Deudas'), savings: item?.type === 'saving' || Boolean(goal) })
  }
  const fixedCategory = Boolean(goal || commitment || item?.commitmentId || debtId || extraId)
  const suggested = !item && !fixedCategory && !source.category ? [...new Set(state.transactions.slice().reverse()
    .filter(entry => selection.has(entry.categoryId)).map(entry => entry.categoryId))].slice(0, 3) : []
  let prefill = item?.amount || source.prefill || ''
  if (!prefill && source.extra) prefill = money(source.extra.allocation.debt, source.extra.amount.currency)
  if (!prefill && commitment) {
    const pending = convert(commitment.pendingInOriginal, commitment.amount.currency, currency, state.settings.rate)
    if (pending) prefill = money(pending, currency)
  }
  const copy = source.category?.planned && !item ? money(source.category.planned, model.currency) : null
  let title = item ? 'Editar movimiento' : 'Registrar gasto'
  if (!item && goal) title = 'Registrar aporte'
  else if (!item && (commitment || debtId)) title = 'Registrar pago'
  const date = item?.date || defaultDate(model.period)
  const canRepeat = !item && !fixedCategory
  const recurringItem = state.categories.find(entry => item && entry.createdFrom === item.id)
  const originalName = goal?.name || commitment?.name || debt?.name || item?.label
  ctx.open(title, `<div class="stack">
    <div class="money-grid">${moneyField('Monto', 'amount', prefill, { required: true, first: true })}
      <label>Moneda<select name="currency">${currencyOptions(currency)}</select></label></div>
    ${copy ? `<button type="button" class="copy-amount" data-copy-amount="${copy.minor / 100}" data-currency="${copy.currency}">
      Usar monto previsto · ${original(copy)}</button>` : ''}
    <label>${fixedCategory ? (goal ? 'Meta' : 'Compromiso') : 'Categoría'}
      ${fixedCategory ? `<input value="${esc(originalName || 'Pago de deuda')}" readonly>` :
        `<select name="category" required><option value="">Elige una categoría</option>${selectOptions(
          [...selection.values()].map(category => [category.id, category.name]), categoryId)}</select>`}</label>
    ${suggested.length ? `<div class="suggestions" aria-label="Categorías recientes">${suggested.map(key =>
      `<button class="chip" type="button" data-suggest="${esc(key)}">${esc(selection.get(key).name)}</button>`).join('')}</div>` : ''}
    ${canRepeat ? `<label>Frecuencia del gasto<select name="repeat">${selectOptions([['once', 'Solo esta vez'], ...Object.entries(expenseFrequencies)], 'once')}</select></label>
      <div class="stack" data-repeat-fields hidden>
        <label>Nombre del gasto fijo<input name="repeatName" maxlength="100" placeholder="Ej. Internet"></label>
        <p class="hint">Este pago queda registrado hoy. El gasto fijo se reserva en tus próximos cobros.</p>
      </div>` : ''}
    ${details('Más opciones', `<div class="stack">${dateField('Fecha del movimiento', 'date', date, 'required')}
      <label>Nota<input name="note" maxlength="240" value="${esc(item?.note)}" autocomplete="off"></label>
      ${debtId && debt ? moneyField('Capital pagado en ' + debt.currency + ' (opcional)', 'principal', item?.principal || '') : ''}
    </div>`)}
    ${recurringItem ? '<p class="hint">Edita o pausa la recurrencia desde Plan. Aquí puedes ajustar el pago registrado.</p>' : ''}
    <p class="hint date-feedback" data-date-feedback></p>
  </div>`, {
    init: form => {
      dateFeedback(form, ctx)
      if (canRepeat) {
        form.elements.repeat.addEventListener('change', () => {
          const recurring = form.elements.repeat.value !== 'once'
          form.querySelector('[data-repeat-fields]').hidden = !recurring
          form.elements.repeatName.required = recurring
        })
      }
      form.addEventListener('click', event => {
        const suggestion = event.target.closest('[data-suggest]')
        const copyButton = event.target.closest('[data-copy-amount]')
        if (suggestion) {
          form.elements.category.value = suggestion.dataset.suggest
          form.querySelectorAll('[data-suggest]').forEach(chip => chip.setAttribute('aria-pressed', String(chip === suggestion)))
        }
        if (copyButton) {
          form.elements.amount.value = copyButton.dataset.copyAmount
          form.elements.currency.value = copyButton.dataset.currency
          form.elements.amount.focus()
        }
      })
      form.elements.date.max = today()
    },
    submit: fields => {
      const minor = amountValue(fields, 'amount')
      const currency = currencyValue(fields)
      const when = dateValue(fields, 'date', today())
      const selected = fixedCategory ? categoryId : fields.get('category')
      const category = selection.get(selected)
      if (!selected || (!category && !fixedCategory)) throw new FieldError('Elige una categoría.', 'category')
      const isSaving = goal || item?.goalId || category?.savings || (fixedCategory && item?.type === 'saving')
      const principal = debt ? amountValue(fields, 'principal', { optional: true, zero: true }) : item?.principal?.minor ?? null
      if (principal !== null && debt) {
        const ceiling = convert(minor, currency, debt.currency, state.settings.rate)
        if (ceiling === null || principal > ceiling) throw new FieldError('El capital debe ser menor o igual al pago en la moneda de la deuda.', 'principal')
      }
      const repeat = canRepeat ? fields.get('repeat') : 'once'
      const isRecurring = repeat !== 'once'
      if (isRecurring && !Object.keys(expenseFrequencies).includes(repeat)) {
        throw new FieldError('Elige una frecuencia válida.', 'repeat')
      }
      if (isRecurring && category?.savings) {
        throw new FieldError('Para un aporte de ahorro, elige «Solo esta vez».', 'repeat')
      }
      if (isRecurring && category?.mode === 'fixed' && category.amount?.minor) {
        throw new FieldError('Esta categoría ya tiene un gasto fijo. Elige «Solo esta vez» para registrar su pago.', 'repeat')
      }
      const recurringName = isRecurring ? requiredText(fields, 'repeatName') : ''
      const txId = item?.id || newId()
      const targetPeriod = planningPeriod(state.settings, when)
      const potential = !item && !isRecurring && !fixedCategory && category?.mode === 'fixed' ?
        budget(state, targetPeriod).commitments.filter(entry => entry.categoryId === selected && entry.pendingInOriginal > 0) : []
      const linked = commitment || (potential.length === 1 ? potential[0] : null)
      if (linked && convert(minor, currency, linked.amount.currency, state.settings.rate) === null) {
        throw new FieldError('Indica un tipo de cambio para registrar un pago en otra moneda.', 'currency')
      }
      let recurring = null
      if (isRecurring) {
        const day = Number(when.slice(-2))
        const nextBill = periodFor({ kind: repeat, anchor: when, day }, when).next
        recurring = {
          id: newId(), name: recurringName, icon: category.icon, mode: 'fixed',
          frequency: repeat, anchor: when, startsOn: nextBill > targetPeriod.next ? nextBill : targetPeriod.next,
          createdFrom: txId, amount: money(minor, currency), due: repeat === 'monthly' ? day : null,
        }
      }
      const result = ctx.commit(draft => {
        if (recurring) upsert(draft.categories, recurring)
        upsert(draft.transactions, {
          id: txId, date: when, amount: money(minor, currency), categoryId: selected,
          type: isSaving ? 'saving' : 'expense', label: recurringName || (fixedCategory || recurringItem ? originalName : category?.name) || 'Deudas',
          note: String(fields.get('note') || '').trim(), commitmentId: linked?.id || item?.commitmentId || null,
          debtId, extraId, goalId: goal?.id || item?.goalId || null,
          principal: principal === null ? null : money(principal, debt?.currency || item.principal.currency),
        })
      }, isRecurring ? 'Gasto y compromiso futuro guardados.' : item ? 'Movimiento actualizado.' :
        isSaving ? 'Aporte registrado.' : 'Movimiento guardado.', { undo: true })
      if (result && source.afterSave && when >= model.period.start && when < model.period.next) return source.afterSave
      return result
    }, footer: item ? deleteButton(item.id, 'delete-movement') : '',
  })
}

function commitment(ctx, id) {
  const item = ctx.model.commitments.find(entry => entry.id === id)
  if (!item) return
  const { currency, minor: planned } = item.amount
  const payments = ctx.state.transactions.filter(tx => tx.commitmentId === id)
  ctx.open(item.name, `<p class="hint">${esc(item.reason)}</p><div class="figures">
    ${figure('Importe previsto', planned, currency)}
    ${figure('Pago registrado', item.paidInOriginal, currency)}
    ${figure('Reserva pendiente', item.pendingInOriginal, currency)}
    ${item.paidInOriginal > planned ? figure('Exceso sobre el previsto', item.paidInOriginal - planned, currency, 'deficit') : ''}
    </div>${payments.length ? `<h3>Pagos vinculados</h3><div class="item-list">${payments.map(payment => row({
      symbol: 'receipt', title: longDate(payment.date), action: 'movement', id: payment.id, right: original(payment.amount),
    })).join('')}</div>` : ''}
    <div class="actions">${button('Registrar pago', 'pay-commitment', { id, symbol: 'plus', className: 'primary' })}</div>`)
}

export const budgetActions = {
  breakdown, calendar, income, commitment, movement,
  jump: (ctx, id) => { if (validDate(id)) { ctx.close(); ctx.setDate(id) } },
  previous: ctx => ctx.setDate(addDays(ctx.period.start, -1)),
  next: ctx => ctx.setDate(ctx.period.next),
  current: ctx => ctx.setDate(today()),
  'pay-commitment': (ctx, id) => movement(ctx, '', {
    commitment: ctx.model.commitments.find(item => item.id === id), afterSave: () => commitment(ctx, id),
  }),
  'delete-income': (ctx, id) => ctx.confirm('Eliminar ingreso', 'Se quitará el ingreso de este período.',
    () => ctx.commit(draft => remove(draft.incomes, id), 'Ingreso eliminado.', { undo: true })),
  'delete-movement': (ctx, id) => ctx.confirm('Eliminar movimiento', 'Se recalcularán el saldo y las reservas vinculadas.',
    () => ctx.commit(draft => remove(draft.transactions, id), 'Movimiento eliminado.', { undo: true })),
}
