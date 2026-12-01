import { expenseFrequencies, longDate, periodLabel, planningPeriod, schedules, today, validDate } from '../domain/calendar.js'
import { newId } from '../domain/data.js'
import { money } from '../domain/money.js'
import { buildWelcome, flexCategories, hasFinancialData, normalizedName, priorities, welcomePreview } from '../domain/welcome.js'
import { button, currencyOptions, dateField, details, esc, field, figure, moneyField, original } from '../ui/components.js'
import { amountValue, currencyValue, dateValue, dueField, dueValue, FieldError, requiredText, scheduleValue, selectOptions, updateSchedule } from '../ui/forms.js'

const names = ['Tu cobro', 'Gastos fijos', 'Prioridades', 'Tu presupuesto']
const shortcutBills = ['Alquiler', 'Recibos', 'Cuota', 'Suscripción']

function scheduleControls(values, now) {
  return `<label>¿Cada cuánto cobras?<select name="schedule">${selectOptions(Object.entries(schedules), values.schedule)}</select></label>
    <div data-schedule-anchor>${dateField('Fecha de un cobro de referencia', 'anchor', values.anchor, 'max="' + now + '"')}</div>
    <div data-schedule-day>${field('¿Qué día del mes cobras?', 'day', values.day, 'type="number" min="1" max="31" step="1"')}</div>`
}

function fixedRow(item, index, currency) {
  const base = 'bill_' + item.id + '_'
  return `<fieldset class="welcome-bill" data-bill="${esc(item.id)}">
    <legend>Gasto fijo ${index + 1}</legend>
    ${button('', 'welcome-remove-bill', { symbol: 'close', title: 'Quitar gasto fijo ' + (index + 1), id: item.id, className: 'icon-button' })}
    ${field('Nombre', base + 'name', item.name, 'maxlength="100" required placeholder="Ej. Internet"')}
    ${moneyField('Monto por pago (' + currency + ')', base + 'amount', item.amount, { required: true })}
    <label>Frecuencia<select name="${base}frequency" data-bill-frequency>${selectOptions(Object.entries(expenseFrequencies), item.frequency)}</select></label>
    <div data-bill-due>${dueField(item.due, base + 'due')}</div>
    <div data-bill-anchor>${dateField('Fecha de referencia', base + 'anchor', item.anchor)}</div>
    <label class="check-label"><input type="checkbox" name="${base}paid"${item.paid ? ' checked' : ''}> Ya lo pagué en este período</label>
  </fieldset>`
}

function updateBill(node) {
  const monthly = node.querySelector('[data-bill-frequency]').value === 'monthly'
  node.querySelector('[data-bill-due]').hidden = !monthly
  const anchor = node.querySelector('[data-bill-anchor]')
  anchor.hidden = monthly
  anchor.querySelector('input').required = !monthly
}

export function startWelcome(ctx, firstLaunch = false) {
  const now = today()
  const state = ctx.state
  const baseSchedule = planningPeriod(state.settings, now).schedule
  const allowInitialPay = !hasFinancialData(state)
  const profile = state.settings.profile || { name: '', priority: 'balance' }
  const values = {
    name: profile.name, priority: profile.priority,
    schedule: baseSchedule.kind, anchor: baseSchedule.anchor, day: baseSchedule.day,
    amount: '', currency: state.settings.currency,
  }
  const fixed = [...state.categories.filter(item => item.mode === 'fixed' && item.amount?.minor).map(item => item.name),
    ...state.debts.map(item => item.name)]
  const baseline = new Set(fixed.map(normalizedName))
  let bills = []
  const spent = Object.entries(flexCategories).map(([categoryId, name]) => ({ categoryId, name, id: newId(), amount: '' }))

  const moneyUnit = () => allowInitialPay ? values.currency : state.settings.currency

  function trackStep(form, index) {
    const copy = () => {
      const fields = new FormData(form)
      if (index === 0) {
        for (const key of ['name', 'amount', 'currency', 'schedule', 'anchor', 'day']) {
          if (fields.has(key)) values[key] = fields.get(key)
        }
      }
      if (index === 1) {
        for (const item of bills) {
          const base = 'bill_' + item.id + '_'
          for (const key of ['name', 'amount', 'frequency', 'anchor']) item[key] = fields.get(base + key)
          item.due = dueValue(fields, base + 'due')
          item.paid = fields.has(base + 'paid')
        }
      }
      if (index === 2) {
        values.priority = fields.get('priority')
        for (const item of spent) item.amount = fields.get('spent_' + item.categoryId)
      }
    }
    form.addEventListener('input', copy)
    form.addEventListener('change', copy)
    return copy
  }

  function payStep() {
    return `<div class="welcome-photo welcome-photo-pay" aria-hidden="true"></div>
      <p class="welcome-intro">Cuéntanos cómo cobras. Con eso calculamos cuánto necesitas para llegar al próximo pago.</p>
      <div class="stack">
        ${field('¿Cómo te gustaría que te llamemos? (opcional)', 'name', values.name, 'maxlength="35" autocomplete="nickname" placeholder="Tu nombre"')}
        ${allowInitialPay ? `<div class="money-grid">${moneyField('Monto que ya recibiste', 'amount', values.amount)}
          <label>Moneda<select name="currency">${currencyOptions(values.currency)}</select></label></div>
          <p class="hint">Déjalo en blanco si aún no has cobrado. Los datos se quedan en este dispositivo.</p>
          ${scheduleControls(values, now)}` : `<p class="hint">Tu calendario actual es ${esc(schedules[baseSchedule.kind].toLowerCase())}. Puedes editarlo desde Ajustes.</p>`}
      </div>`
  }

  function billsStep() {
    return `<div class="welcome-photo welcome-photo-bills" aria-hidden="true"></div>
      <p class="welcome-intro">Agrega los pagos que se repiten. Entre Pagos aparta lo que haga falta en cada cobro.</p>
      ${fixed.length ? `<p class="hint">Ya tienes guardado: ${esc(fixed.join(', '))}.</p>` : ''}
      <div class="suggestions" data-bill-shortcuts>
        ${shortcutBills.filter(name => !baseline.has(normalizedName(name))).map(name =>
          button(name, 'welcome-add-bill', { className: 'chip', id: name, symbol: 'plus' })).join('')}
      </div>
      <div class="stack" data-welcome-bills></div>
      ${button('Agregar gasto fijo', 'welcome-add-bill', { className: 'secondary', symbol: 'plus' })}`
  }

  function prioritiesStep() {
    const choices = Object.entries(priorities).map(([key, item]) =>
      `<label class="welcome-choice"><input name="priority" type="radio" value="${key}"${values.priority === key ? ' checked' : ''} required>
        <span>${esc(item.label)}</span></label>`).join('')
    return `<fieldset class="welcome-priorities"><legend>¿Qué quieres hacer con lo que sobra?</legend>${choices}</fieldset>
      ${details('Registrar gastos variables que ya hice', `<div class="stack">
        <p class="hint">Escribe solo lo que ya gastaste desde el último cobro. Deja en blanco lo que aún vas a gastar.</p>
        ${spent.map(item => moneyField(item.name + ' (' + moneyUnit() + ')', 'spent_' + item.categoryId, item.amount)).join('')}
      </div>`, 'receipt')}`
  }

  const answers = { setup: null, commitments: [], spending: [], profile }

  function reviewStep() {
    const model = welcomePreview(state, answers, now)
    const { currency } = model
    const amount = money(model.available, currency)
    const greeting = values.name ? `<p class="welcome-intro">${esc(values.name)}, ya puedes revisar tu presupuesto.</p>` : ''
    return `<div class="welcome-summary">
      <span>${model.available < 0 ? 'Falta para gastos y reservas' : 'Disponible hasta el próximo cobro'}</span>
      <strong>${original(model.available < 0 ? money(-model.available, currency) : amount)}</strong>
      <small>${esc(periodLabel(model.period))} · próximo cobro el ${esc(longDate(model.period.next))}</small>
    </div>
    ${greeting}
    <div class="figures">
      ${figure('Cobro e ingresos recibidos', model.received, currency)}
      ${figure('Gastos fijos pendientes', model.reserved, currency)}
      ${figure('Gastos ya registrados', model.expenses, currency)}
      ${figure('Ahorro sugerido', model.plannedSaving, currency)}
    </div>
    ${model.received ? details('Ver el reparto de gastos variables', `<div class="figures">${model.categories
      .filter(item => item.mode === 'auto' && !item.savings && item.planned)
      .map(item => figure(item.name, item.planned, currency)).join('')}</div>`, 'plan') : ''}
    <p class="hint">${model.received ? 'Puedes ajustar tus categorías y prioridades desde Plan.' : 'Registra tu primer cobro en Hoy para calcular el reparto.'}</p>`
  }

  const steps = [payStep, billsStep, prioritiesStep, reviewStep]

  function openStep(index, replace = true) {
    const progress = `<div class="welcome-progress">
        <div><span>Paso ${index + 1} de ${steps.length}</span><strong>${esc(names[index])}</strong></div>
        <progress value="${index + 1}" max="${steps.length}" aria-label="Avance de la configuración"></progress>
      </div>`
    const primaryLabels = ['Continuar', 'Continuar', 'Ver mi presupuesto', 'Entrar a Entre Pagos']
    const titles = ['Organiza tu próximo cobro', '¿Qué pagas siempre?', '¿Qué prefieres priorizar?', 'Tu presupuesto está listo']
    ctx.open(titles[index], `<div class="welcome-step" data-welcome-step="${index + 1}">${progress}${steps[index]()}</div>`, {
      replace, label: primaryLabels[index],
      footer: index ? button('Atrás', 'welcome-previous', { className: 'secondary', symbol: 'left' }) :
        firstLaunch ? button('Ahora no', 'welcome-skip', { className: 'subtle' }) : '',
      init(form) {
        if (index === 0 && allowInitialPay) updateSchedule(form)
        const list = form.querySelector('[data-welcome-bills]')
        const paint = focusId => {
          if (!list) return
          list.innerHTML = bills.map((item, i) => fixedRow(item, i, moneyUnit())).join('')
          list.querySelectorAll('[data-bill]').forEach(updateBill)
          if (focusId) form.elements['bill_' + focusId + '_name']?.focus()
        }
        if (index === 1) paint()
        if (index === 2 && spent.some(item => item.amount)) form.querySelector('.fold').open = true
        const sync = trackStep(form, index)
        form.addEventListener('change', event => {
          if (event.target.matches('[data-bill-frequency]')) updateBill(event.target.closest('[data-bill]'))
        })
        form.addEventListener('click', event => {
          const control = event.target.closest('[data-action^=welcome-]')
          if (!control) return
          event.preventDefault()
          event.stopPropagation()
          const { action, id } = control.dataset
          sync()
          if (action === 'welcome-previous') openStep(index - 1)
          if (action === 'welcome-skip' && ctx.commit(draft => { draft.settings.onboarded = true })) ctx.close()
          if (action === 'welcome-add-bill') {
            const bill = { id: newId(), name: id || '', amount: '', frequency: 'monthly', due: null, anchor: now, paid: false }
            bills.push(bill)
            paint(bill.id)
          }
          if (action === 'welcome-remove-bill') {
            const removed = bills.findIndex(item => item.id === id)
            bills = bills.filter(item => item.id !== id)
            paint(bills[Math.max(0, removed - 1)]?.id)
            if (!bills.length) form.querySelector('[data-action=welcome-add-bill]:last-of-type')?.focus()
          }
        })
      },
      submit(fields) {
        if (index === 0) {
          answers.profile = { ...answers.profile, name: String(fields.get('name') || '').trim() }
          if (allowInitialPay) {
            const schedule = scheduleValue(fields, baseSchedule)
            if (schedule.anchor > now || !validDate(schedule.anchor)) {
              throw new FieldError('Elige una fecha de cobro de hoy o anterior.', 'anchor')
            }
            const currency = currencyValue(fields)
            if (answers.setup && currency !== answers.setup.currency &&
                (bills.some(item => item.amount) || spent.some(item => item.amount))) {
              throw new FieldError('Para cambiar de moneda, quita primero los importes de los otros pasos.', 'currency')
            }
            answers.setup = { schedule, currency, amount: amountValue(fields, 'amount', { optional: true }) }
          }
        }
        if (index === 1) {
          const used = new Set(baseline)
          answers.commitments = bills.map(item => {
            const base = 'bill_' + item.id + '_'
            const name = requiredText(fields, base + 'name')
            const label = normalizedName(name)
            if (used.has(label)) throw new FieldError('Ya tienes un gasto fijo con ese nombre.', base + 'name')
            used.add(label)
            const frequency = fields.get(base + 'frequency')
            const monthly = frequency === 'monthly'
            return { id: item.id, name, frequency, amount: amountValue(fields, base + 'amount'),
              anchor: monthly ? now : dateValue(fields, base + 'anchor'),
              due: monthly ? dueValue(fields, base + 'due') : null, paid: fields.has(base + 'paid') }
          })
        }
        if (index === 2) {
          answers.profile = { ...answers.profile, priority: fields.get('priority') }
          answers.spending = spent.map(item => ({
            id: item.id, categoryId: item.categoryId,
            amount: amountValue(fields, 'spent_' + item.categoryId, { optional: true, zero: true }),
          }))
        }
        if (index === 3) return ctx.finishWelcome(buildWelcome(state, answers, now), now)
        return () => openStep(index + 1)
      },
    })
  }

  openStep(0, false)
}
