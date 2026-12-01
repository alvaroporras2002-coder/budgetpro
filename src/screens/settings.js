import { budget } from '../domain/budget.js'
import { longDate, periodFor, today } from '../domain/calendar.js'
import { convert, money } from '../domain/money.js'
import { referenceRate } from '../domain/rates.js'
import { downloadBackup, freshState, readBackup } from '../domain/storage.js'
import { amount, button, currencyOptions, esc, figure, icon, moneyField, row, scheduleFields } from '../ui/components.js'
import { amountValue, currencyValue, FieldError, scheduleValue, selectOptions, updateSchedule, upsert } from '../ui/forms.js'

function settings(ctx) {
  const theme = ctx.state.settings.theme
  ctx.open('Ajustes', `<div class="item-list">
    ${row({ symbol: 'calendar', title: 'Frecuencia de cobro', action: 'schedule', right: icon('right') })}
    ${row({ symbol: 'exchange', title: 'Moneda y tipo de cambio', subtitle: ctx.state.settings.currency, action: 'currency', right: icon('right') })}
  </div>
  <div class="stack settings-preferences"><label>Apariencia<select name="theme">
    ${selectOptions([['system', 'Usar la del sistema'], ['light', 'Clara'], ['dark', 'Oscura']], theme)}</select></label></div>
  <h3>Respaldo de datos</h3>
  <div class="actions">${button('Exportar JSON', 'export')}
    <button class="secondary" data-action="select-import" type="button">Importar JSON</button>
    <input type="file" name="importFile" accept=".json,application/json" hidden>
  </div>
  <div class="actions">${button('Borrar todos mis datos', 'erase', { className: 'destructive' })}</div>`, {
    init: form => {
      form.elements.theme.addEventListener('change', () => {
        if (!ctx.commit(draft => { draft.settings.theme = form.elements.theme.value }, 'Apariencia actualizada.')) {
          form.elements.theme.value = ctx.state.settings.theme
        }
      })
      form.elements.importFile.addEventListener('change', async event => {
        const file = event.target.files[0]
        if (!file) return
        try {
          const data = await readBackup(file)
          if (!form.isConnected) return
          ctx.confirm('Importar respaldo', 'El archivo contiene ' + data.transactions.length +
            ' movimientos. Al confirmar, reemplazará los datos de este dispositivo.',
          () => ctx.replace(data, 'Respaldo importado.'), 'Reemplazar datos')
        } catch (error) {
          ctx.notify(error.message, { error: true })
          event.target.value = ''
        }
      })
    },
  })
}

function schedule(ctx) {
  ctx.open('Frecuencia de cobro', `<div class="stack">${scheduleFields(ctx.state.settings)}
    <p class="hint">Los movimientos conservan sus fechas. Los períodos se agrupan según el calendario seleccionado.</p></div>`, {
    init: updateSchedule, submit: fields => {
      const schedule = scheduleValue(fields, ctx.state.settings.schedule)
      return ctx.commit(draft => { draft.settings.schedule = schedule }, 'Calendario actualizado.')
    },
  })
}

function currency(ctx) {
  const { state, period } = ctx
  const previous = state.settings.currency
  let referenced = state.settings.rateDate ? { rate: state.settings.rate, date: state.settings.rateDate } : null
  ctx.open('Moneda y tipo de cambio', `<div class="stack">
    <label>Moneda para mostrar saldos<select name="currency">${currencyOptions(previous)}</select></label>
    <label>Colones por 1 USD<input name="rate" type="number" step="any" min="0.001" max="100000" inputmode="decimal"
      value="${esc(state.settings.rate)}" placeholder="Tipo de cambio"></label>
    <button type="button" class="secondary" data-reference>${icon('exchange')}<span>Consultar referencia</span></button>
    <p class="hint" data-rate-source aria-live="polite"></p>
    <div class="figures" data-conversion-preview aria-live="polite"></div>
    <p class="hint">El tipo de cambio se aplica a las vistas. Cada movimiento conserva su importe y moneda original.</p>
  </div>`, {
    label: 'Confirmar moneda',
    init: form => {
      const preview = form.querySelector('[data-conversion-preview]')
      const input = form.elements.rate
      const source = form.querySelector('[data-rate-source]')
      const paint = () => {
        const selected = form.elements.currency.value
        const rate = input.value ? Number(input.value) : null
        source.textContent = (referenced && rate === referenced.rate) ? 'Frankfurter · ' + longDate(referenced.date) : ''
        const model = budget({ ...state, settings: { ...state.settings, currency: selected, rate } }, period)
        preview.innerHTML = figure('Disponible actual', ctx.model.available, previous) +
          figure('Vista previa · ' + selected, model.available, selected, 'figure-total') +
          (rate && rate > 0 ? `<p class="hint">1 USD equivale a ${amount(convert(100, 'USD', 'CRC', rate), 'CRC')}.</p>` : '') +
          (model.missingConversion ? '<p class="hint">Para incluir importes en otra moneda, indica el tipo de cambio.</p>' : '')
      }
      form.addEventListener('input', paint)
      form.addEventListener('change', paint)
      paint()
      const lookup = form.querySelector('[data-reference]')
      lookup.addEventListener('click', async () => {
        lookup.disabled = true
        source.textContent = 'Consultando referencia…'
        try {
          referenced = await referenceRate()
          input.value = referenced.rate
          paint()
        } catch {
          source.textContent = 'La referencia no está disponible. Puedes ingresar el tipo de cambio.'
        } finally {
          lookup.disabled = false
        }
      })
    },
    submit: fields => {
      const next = currencyValue(fields)
      const rate = fields.get('rate') === '' ? null : Number(fields.get('rate'))
      if (rate !== null && (!Number.isFinite(rate) || rate < 0.001 || rate > 100000)) {
        throw new FieldError('Ingresa un tipo de cambio entre 0,001 y 100 000.', 'rate')
      }
      const model = budget({ ...state, settings: { ...state.settings, currency: next, rate } }, period)
      if (next !== previous && model.missingConversion) throw new FieldError('Indica el tipo de cambio para convertir el saldo de este período.', 'rate')
      return ctx.commit(draft => {
        draft.settings.currency = next
        draft.settings.rate = rate
        draft.settings.rateDate = referenced && referenced.rate === rate ? referenced.date : ''
      }, 'Moneda actualizada.')
    },
  })
}

export function onboarding(ctx) {
  const { settings } = ctx.state
  ctx.open('Configura tu primer cobro', `<div class="stack">
    <label>Moneda<select name="currency">${currencyOptions(settings.currency)}</select></label>
    ${scheduleFields(settings)}
    ${moneyField('Primer ingreso recibido (opcional)', 'firstIncome')}
  </div>`, { label: 'Guardar configuración', init: updateSchedule,
    footer: button('Omitir', 'skip-setup', { className: 'subtle' }),
    submit: fields => {
      const currency = currencyValue(fields)
      const schedule = scheduleValue(fields, settings.schedule)
      const minor = amountValue(fields, 'firstIncome', { zero: true, optional: true })
      const date = periodFor(schedule, today()).start
      return ctx.commit(draft => {
        Object.assign(draft.settings, { currency, schedule, onboarded: true })
        if (minor !== null) upsert(draft.incomes, { id: date, date, amount: money(minor, currency), received: true })
      }, 'Configuración guardada.')
    },
  })
}

export const settingsActions = {
  settings, schedule, currency, onboarding,
  'skip-setup': ctx => {
    if (ctx.commit(draft => { draft.settings.onboarded = true })) ctx.close()
  },
  export: ctx => downloadBackup(ctx.state),
  'select-import': ctx => ctx.sheetForm.elements.importFile.click(),
  erase: ctx => ctx.confirm('Borrar todos los datos', 'Se eliminarán los movimientos, metas, deudas y planes de este dispositivo.',
    () => ctx.replace({ ...freshState(), settings: { ...freshState().settings, onboarded: true } }, 'Datos borrados.'), 'Borrar todos los datos'),
}
