import { copyData, hasOwn } from './domain/data.js'
import { budget } from './domain/budget.js'
import { milestoneReached } from './domain/milestones.js'
import { attachMotion } from './ui/motion.js'
import { shouldWelcome } from './domain/welcome.js'
import { planningPeriod, today } from './domain/calendar.js'
import { freshState, STORAGE_KEY, validateState, writeStorage } from './domain/storage.js'
import { todayScreen } from './screens/today.js'
import { planScreen } from './screens/plan.js'
import { goalsScreen } from './screens/goals.js'
import { activityScreen } from './screens/activity.js'
import { budgetActions } from './screens/budget-dialogs.js'
import { planActions } from './screens/plan-dialogs.js'
import { goalActions } from './screens/goal-dialogs.js'
import { investmentGuide } from './screens/investment.js'
import { startWelcome } from './screens/welcome.js'
import { settingsActions } from './screens/settings.js'
import { button, esc, icon, periods, rateAlert } from './ui/components.js'

const tabs = {
  today: { title: 'Hoy', icon: 'home' },
  plan: { title: 'Plan', icon: 'plan' },
  goals: { title: 'Metas', icon: 'target' },
  activity: { title: 'Actividad', icon: 'activity' },
}
const routeHash = { today: '#hoy', plan: '#plan', goals: '#metas', activity: '#actividad' }
const screens = { today: todayScreen, plan: planScreen, goals: (_, state) => goalsScreen(state), activity: activityScreen }
const actions = { ...budgetActions, ...planActions, ...goalActions, ...settingsActions, investment: investmentGuide, welcome: ctx => startWelcome(ctx) }
const app = document.querySelector('#app')
const dialog = document.querySelector('#sheet')
const notice = document.querySelector('#notice')
const media = matchMedia('(prefers-color-scheme: dark)')
let state
let rawStorage
let loadError = false
let route = Object.keys(routeHash).find(key => routeHash[key] === location.hash) || 'today'
let selectedDate = today()
let model
let filter = 'all'
let undoState = null
let pendingNotice
let noticeTimer
let modal
let modalTrail = []
let opener
let manualClose = false

try {
  rawStorage = localStorage.getItem(STORAGE_KEY)
  state = rawStorage ? validateState(JSON.parse(rawStorage)) : freshState()
} catch {
  loadError = true
  state = freshState()
}

function applyTheme() {
  const theme = state.settings.theme === 'system' ? (media.matches ? 'dark' : 'light') : state.settings.theme
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name=theme-color]').content = theme === 'dark' ? '#16231d' : '#f1f5ed'
}

function render() {
  applyTheme()
  const period = ctx.period
  model = budget(state, period)
  const current = period.start === planningPeriod(state.settings, today()).start
  const links = Object.entries(tabs).map(([key, tab]) => `<a href="${routeHash[key]}" data-action="nav" data-id="${key}"${key === route ?
    ' aria-current="page"' : ''}>${icon(tab.icon)}<span>${tab.title}</span></a>`).join('')
  app.innerHTML = `<div class="app-shell" data-tab="${route}">
    <header class="branding">
      <a class="wordmark" href="#hoy" data-action="nav" data-id="today"><img src="./assets/icon.svg" alt="" width="38" height="38"><span>Entre Pagos</span></a>
      ${button('', 'settings', { className: 'icon-button', title: 'Ajustes', symbol: 'settings' })}
    </header>
    <nav class="tabs" aria-label="Navegación principal">${links}</nav>
    <div class="workspace">
      <header class="page-head"><h1 id="page-title" tabindex="-1">${tabs[route].title}</h1>
        ${route === 'goals' ? '' : `<div class="page-controls">${periods(period, current)}</div>`}
      </header>
      <main id="contenido" tabindex="-1" aria-labelledby="page-title" class="page-body">
        ${loadError ? `<div class="inline-alert" role="alert">${icon('info')}<p>No se pudieron leer los datos guardados. Usa Ajustes para importar un respaldo o borrar los datos.</p></div>` : ''}
        ${route === 'goals' ? '' : rateAlert(model)}
        ${screens[route](model, state, filter)}
      </main>
    </div>
  </div>`
}

function showNotice() {
  const target = dialog.open ? dialog.querySelector('.sheet-notice') : notice
  const inactive = dialog.open ? notice : dialog.querySelector('.sheet-notice')
  if (inactive) inactive.hidden = true
  if (!target) return
  target.hidden = !pendingNotice
  if (!pendingNotice) return
  const { text, error, milestone } = pendingNotice
  target.dataset.milestone = milestone || ''
  target.innerHTML = `<span role="${error ? 'alert' : 'status'}">${icon(milestone ? 'trophy' : error ? 'info' : 'check')}${esc(text)}</span>
    ${undoState && !error ? button('Deshacer', 'undo', { className: 'undo-button' }) : ''}`
  target.classList.toggle('error-notice', error)
}

function notify(text, { error = false, milestone } = {}) {
  pendingNotice = { text, error, milestone }
  clearTimeout(noticeTimer)
  showNotice()
  noticeTimer = setTimeout(() => {
    pendingNotice = null
    undoState = null
    showNotice()
  }, error ? 11000 : undoState ? 14000 : milestone ? 6500 : 4200)
}

function persist(next, text, { undo = false, replace = false } = {}) {
  try {
    if (loadError && !replace) throw new Error('invalid storage')
    if (!replace && localStorage.getItem(STORAGE_KEY) !== rawStorage) {
      notify('Los datos cambiaron en otra pestaña. Recarga antes de guardar.', { error: true })
      return false
    }
    writeStorage(localStorage, next)
    rawStorage = JSON.stringify(next)
  } catch {
    notify('No se guardó el cambio. Revisa el almacenamiento del navegador.', { error: true })
    return false
  }
  const milestone = text && !replace && text !== 'Cambio deshecho.' ? milestoneReached(state, next) : null
  undoState = undo ? state : null
  state = next
  loadError = false
  render()
  if (milestone) notify(milestone.percent === 100 ? 'Meta alcanzada · ' + milestone.name :
    'Logro del ' + milestone.percent + ' % · ' + milestone.name, { milestone: milestone.percent })
  else if (text) notify(text)
  else {
    pendingNotice = null
    showNotice()
  }
  return true
}

function sizeSheet() {
  const viewport = window.visualViewport
  const visible = viewport?.height || window.innerHeight
  const keyboard = Math.max(0, window.innerHeight - visible - (viewport?.offsetTop || 0))
  dialog.style.setProperty('--visible-height', visible + 'px')
  dialog.style.setProperty('--keyboard-inset', keyboard + 'px')
}

window.visualViewport?.addEventListener('resize', sizeSheet)
window.visualViewport?.addEventListener('scroll', sizeSheet)
window.addEventListener('resize', sizeSheet)

function renderModal(view) {
  const { title, body, options } = view
  dialog.innerHTML = `<div class="sheet-inner">
    <header class="sheet-header">
      ${modalTrail.length ? button('', 'sheet-back', { title: 'Atrás', symbol: 'left', className: 'icon-button' }) : ''}
      <h2 id="sheet-title" tabindex="-1">${esc(title)}</h2>
      ${button('', 'close', { className: 'icon-button', symbol: 'close', title: 'Cerrar' })}
    </header>
    <form class="sheet-form">
      <div class="sheet-content">${body}<p class="form-error" data-form-error role="alert" hidden></p></div>
      ${options.submit || options.footer ? `<footer class="sheet-footer">${options.footer || ''}${options.submit ?
        `<button type="submit" class="primary">${esc(options.label || 'Guardar')}</button>` : ''}</footer>` : ''}
    </form>
    <div class="notice sheet-notice" hidden></div>
  </div>`
  const form = dialog.querySelector('form')
  let submitting = false
  const clearError = () => {
    form.querySelector('[data-form-error]').hidden = true
    form.querySelector('[aria-invalid=true]')?.removeAttribute('aria-invalid')
  }
  form.addEventListener('input', clearError)
  form.addEventListener('submit', async event => {
    event.preventDefault()
    if (!options.submit || submitting) return
    submitting = true
    const submit = form.querySelector('[type=submit]')
    submit.disabled = true
    clearError()
    try {
      const result = await options.submit(new FormData(form))
      if (!form.isConnected) return
      if (result === false) return
      if (typeof result === 'function') {
        modalTrail = []
        modal = null
        result()
      } else close()
    } catch (error) {
      const output = form.querySelector('[data-form-error]')
      output.textContent = error.field ? error.message : 'No se pudo completar la operación. Revisa los datos e inténtalo otra vez.'
      output.hidden = false
      if (error.field) {
        const field = form.elements[error.field]
        if (field?.closest('details')) field.closest('details').open = true
        field?.setAttribute('aria-invalid', 'true')
        field?.focus()
      }
    } finally {
      if (form.isConnected) {
        submitting = false
        submit.disabled = false
      }
    }
  })
  dialog.dataset.sheetKind = form.querySelector('[data-welcome-step]') ? 'welcome' :
    form.querySelector('[name=target]') ? 'goal' :
    form.querySelector('[name=amount]') ? 'money' : 'general'
  options.init?.(form)
  sizeSheet()
  if (!dialog.open) dialog.showModal()
  const focus = form.querySelector('[data-first]') || dialog.querySelector('#sheet-title')
  focus.focus({ preventScroll: true })
  dialog.scrollTop = 0
  showNotice()
}

function open(title, body, options = {}) {
  if (!dialog.open) {
    opener = document.activeElement
    history.pushState({ entrePagos: true, route, sheet: true }, '', routeHash[route])
  } else if (modal && !options.replace) {
    modalTrail.push(modal)
  }
  modal = { title, body, options }
  renderModal(modal)
}

function hide() {
  if (!dialog.open) return
  dialog.close()
  dialog.innerHTML = ''
  modalTrail = []
  modal = null
  if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true })
  else {
    const preferred = opener?.dataset?.action && [...app.querySelectorAll('[data-action]')].find(element =>
      element.dataset.action === opener.dataset.action && element.dataset.id === opener.dataset.id && element.offsetWidth)
    const fallback = preferred || app.querySelector('#page-title')
    fallback?.focus({ preventScroll: true })
  }
  showNotice()
}

function close() {
  if (!dialog.open) return
  hide()
  if (history.state?.sheet && !manualClose) {
    manualClose = true
    history.back()
  }
}

function jumpRoute(key, push = true) {
  if (!hasOwn(tabs, key) || route === key) return
  route = key
  if (push) history.pushState({ entrePagos: true, route }, '', routeHash[route])
  render()
  app.querySelector('#page-title')?.focus({ preventScroll: true })
  window.scrollTo(0, 0)
}

const ctx = {
  get state() { return state },
  get period() { return planningPeriod(state.settings, selectedDate) },
  get model() { return model },
  get sheetForm() { return dialog.querySelector('form') },
  open, close, notify,
  setDate(date) {
    selectedDate = date
    render()
  },
  confirm(title, question, submit, label = 'Eliminar') {
    open(title, `<p class="confirm-copy">${esc(question)}</p>`, {
      label, submit, footer: button('Cancelar', 'sheet-back', { className: 'secondary' }),
    })
  },
  commit(update, text, options) {
    const next = copyData(state)
    update(next)
    return persist(next, text, options)
  },
  finishWelcome(next, date) {
    if (!persist(next, 'Tu presupuesto está listo.')) return false
    selectedDate = date
    route = 'today'
    hide()
    history.replaceState({ entrePagos: true, route }, '', routeHash[route])
    render()
    app.querySelector('#page-title')?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
    return true
  },
  resetBudget() {
    const next = freshState()
    next.settings.welcomeSeen = true
    if (!persist(next, '', { replace: true })) return false
    ctx.setDate(today())
    return () => startWelcome(ctx, true)
  },
  replace(next, text) {
    const saved = persist(next, text, { replace: true })
    if (saved) ctx.setDate(today())
    return saved
  },
}

history.replaceState({ entrePagos: true, route }, '', routeHash[route])
window.addEventListener('popstate', event => {
  manualClose = false
  if (dialog.open) hide()
  if (event.state?.route) jumpRoute(event.state.route, false)
  if (event.state?.sheet) history.replaceState({ entrePagos: true, route }, '', routeHash[route])
})
dialog.addEventListener('cancel', event => {
  event.preventDefault()
  close()
})
dialog.addEventListener('click', event => {
  if (event.target === dialog) close()
})
media.addEventListener('change', applyTheme)
window.addEventListener('storage', event => {
  if (event.key !== STORAGE_KEY) return
  if (dialog.open) {
    notify('Se actualizaron los datos en otra pestaña. Recarga para editar la versión actual.', { error: true })
    return
  }
  try {
    state = event.newValue ? validateState(JSON.parse(event.newValue)) : freshState()
    rawStorage = event.newValue
    loadError = false
  } catch {
    loadError = true
  }
  undoState = null
  render()
})

document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-action]')
  if (!trigger || trigger.disabled) return
  const { action, id } = trigger.dataset
  if (trigger.tagName === 'A' && (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return
  event.preventDefault()
  if (action === 'nav') {
    jumpRoute(id)
  } else if (action === 'filter') {
    filter = id
    render()
    app.querySelector('[data-action=filter][aria-pressed=true]')?.focus()
  } else if (action === 'close') {
    close()
  } else if (action === 'sheet-back') {
    const previous = modalTrail.pop()
    if (!previous) close()
    else {
      modal = previous
      renderModal(modal)
    }
  } else if (action === 'undo') {
    if (!undoState) return
    if (persist(undoState, 'Cambio deshecho.')) close()
  } else if (hasOwn(actions, action)) {
    actions[action](ctx, id)
  }
})

attachMotion(document)
render()
if (!loadError && shouldWelcome(state)) {
  ctx.commit(draft => { draft.settings.welcomeSeen = true })
  startWelcome(ctx, true)
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('../sw.js', import.meta.url), { updateViaCache: 'none' })
    .catch(error => console.warn('No se pudo habilitar el acceso sin conexión.', error))
}
