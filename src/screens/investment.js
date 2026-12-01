import { investment } from '../domain/simulate.js'
import { parseMinor } from '../domain/money.js'
import { details, figure, moneyField } from '../ui/components.js'
import { selectOptions } from '../ui/forms.js'

const sources = {
  risks: 'https://www.sugeval.fi.cr/cr/es/informacion-inversionistas/riesgos-y-beneficios.html',
  register: 'https://serviciosexternos.sugeval.fi.cr/RNVIWeb/',
  assets: 'https://www.investor.gov/additional-resources/general-resources/publications-research/info-sheets/beginners-guide-asset',
  dca: 'https://www.investor.gov/introduction-investing/investing-basics/glossary/dollar-cost-averaging',
  index: 'https://www.investor.gov/informacion-en-espanol/fondos-indexados',
  leverage: 'https://www.investor.gov/introduction-investing/general-resources/news-alerts/alerts-bulletins/investor-bulletins/leveraged-investing-strategies-know-risks-using-these-advanced-investment-tools',
}

const link = (label, key) => `<a href="${sources[key]}" target="_blank" rel="noopener noreferrer">${label}</a>`

const beginner = `<p>Empieza por separar el dinero de tus recibos, deudas próximas y emergencias del dinero que podrías dejar invertido. Define para qué lo quieres, cuándo lo necesitarías y cuánto podrías perder sin desordenar tu presupuesto.</p>
  <h4>Riesgo bajo · Cuidar el capital</h4>
  <p>Compara depósitos a plazo y, en el mercado de valores, deuda de corto plazo de emisores de buena calidad. Lee las reglas de retiro, la moneda y las comisiones. Si bloqueas el dinero hasta el vencimiento, podrías pagar una penalización o no poder disponer de él cuando lo necesites. En deuda, el emisor podría incumplir y el precio podría bajar antes del vencimiento.</p>
  <h4>Práctica</h4>
  <p>Imagina un gasto en seis meses. Compara una cuenta con retiro inmediato con un depósito que vence en doce meses. Anota cuánto dinero tendrías disponible en la fecha del gasto y qué pasaría si necesitas retirarlo antes.</p>
  <p class="lesson-source">${link('Riesgos y beneficios · SUGEVAL', 'risks')}</p>`

const intermediate = `<p>La diversificación reparte la exposición entre activos, emisores y mercados. Revisa qué contiene cada fondo: dos fondos con nombres distintos pueden tener muchas de las mismas posiciones.</p>
  <h4>Riesgo moderado · Combinar activos</h4>
  <p>Una cartera que combina bonos y un fondo indexado amplio de acciones puede reducir la concentración. Su riesgo depende de la mezcla, de la calidad y duración de los bonos y de la moneda. Un fondo indexado sigue un índice, puede bajar con el mercado y cobra gastos que reducen el rendimiento neto.</p>
  <h4>Aportes periódicos</h4>
  <p>Ejemplo ficticio: con dos aportes de ₡10 000, compras 10 unidades cuando valen ₡1 000 y 5 cuando valen ₡2 000. El costo promedio queda cerca de ₡1 333 por unidad, antes de comisiones. Aportar un monto constante facilita la disciplina y sigues expuesto a pérdidas si el precio cae.</p>
  <p class="lesson-source">${link('Fondos indexados · Investor.gov', 'index')} · ${link('Aportes periódicos · Investor.gov', 'dca')}</p>`

const advanced = `<h4>Rebalanceo y costos</h4>
  <p>Si una cartera de práctica empieza con 60 % en acciones y 40 % en bonos y las acciones suben al 70 %, puedes dirigir aportes nuevos a bonos para acercarte al reparto original. Compara esa opción con vender posiciones, tomando en cuenta comisiones, impuestos y el costo de convertir entre CRC y USD.</p>
  <h4>Riesgo alto · Concentración y apalancamiento</h4>
  <p>Una acción individual o un fondo sectorial puede caer aunque el mercado general se mantenga estable. En una cuenta con margen o ciertas estrategias de opciones, las pérdidas pueden superar el aporte inicial. El intermediario podría exigir fondos adicionales o liquidar posiciones.</p>
  <h4>Prueba de estrés</h4>
  <p>En un ejemplo sin deuda, ₡100 000 que caen 30 % quedan en ₡70 000. Para volver al valor inicial requieren una subida de aproximadamente 42,9 %. Prueba caídas similares en una hoja o simulación antes de poner dinero real en una estrategia que amplifica pérdidas.</p>
  <p class="lesson-source">${link('Diversificación y rebalanceo · Investor.gov', 'assets')} · ${link('Riesgos del apalancamiento · Investor.gov', 'leverage')}</p>`

export function investmentGuide(ctx) {
  ctx.open('Inversión y consejos', `<div class="investment-cover" aria-hidden="true"></div>
    <p class="hint">Aprende a comparar opciones por plazo, costos y riesgo. Los ejemplos son educativos y no mueven tu dinero.</p>
    <div class="investment-lessons">
      ${details('Principiante · Cuidar el capital', beginner, 'wallet')}
      ${details('Intermedio · Diversificar y aportar', intermediate, 'plan')}
      ${details('Avanzado · Rebalancear y medir pérdidas', advanced, 'chart')}
    </div>
    <div class="investment-checklist">
      <h3>Antes de elegir una inversión</h3>
      <ul>
        <li>Identifica cuándo necesitarías el dinero y cuánto tiempo puede tardar un retiro.</li>
        <li>Lee el prospecto y compara moneda, comisiones, penalizaciones y la posibilidad de perder capital.</li>
        <li>Para productos del mercado de valores costarricense, consulta la entidad y el producto en el registro.</li>
      </ul>
      <p class="lesson-source">${link('Consultar el registro de SUGEVAL', 'register')}</p>
      <div class="investment-note" aria-hidden="true"></div>
    </div>
    ${details('Simular aportes y caídas', `<div class="stack">
      <p class="hint">Escenarios ilustrativos con aporte al final de cada mes. Omite impuestos, inflación y comisiones. Las tasas del ejercicio son editables.</p>
      <div class="field-grid">${moneyField('Monto inicial', 'initial', '0')}${moneyField('Aporte mensual', 'monthly', '0')}</div>
      <label>Plazo<select name="years">${selectOptions([1, 3, 5, 10, 20].map(n => [n, n === 1 ? '1 año' : n + ' años']), 5)}</select></label>
      <label>Tasa anual del escenario (%)<input name="simRate" type="number" inputmode="decimal" value="5" min="-99" max="30" step="any"></label>
      <div class="figures" data-guide-results aria-live="polite"></div>
    </div>`, 'chart')}`, {
    init: form => {
      const render = () => {
        const base = parseMinor(form.elements.initial.value || '0')
        const contribution = parseMinor(form.elements.monthly.value || '0')
        const result = form.querySelector('[data-guide-results]')
        const raw = form.elements.simRate.value
        const rate = Number(raw)
        if (base === null || contribution === null || !raw || rate < -99 || rate > 30) {
          result.textContent = 'Escribe montos válidos y una tasa entre −99 % y 30 %.'
          return
        }
        const currency = ctx.model.currency
        const years = Number(form.elements.years.value)
        result.innerHTML = [rate, 0, -10].map((scenario, index) => {
          const calculation = investment(base, contribution, years, scenario)
          const name = ['Tu escenario', 'Sin rendimiento', 'Escenario de caída'][index]
          return `<div class="result-block"><h3>${name} · ${scenario} % anual</h3>
            ${figure('Aportes', calculation.contributions, currency)}
            ${figure(calculation.profit < 0 ? 'Pérdida simulada' : 'Ganancia simulada', calculation.profit, currency)}
            ${figure('Saldo estimado', calculation.total, currency)}
          </div>`
        }).join('')
      }
      render()
      form.addEventListener('input', render)
      form.addEventListener('change', render)
    },
  })
}
