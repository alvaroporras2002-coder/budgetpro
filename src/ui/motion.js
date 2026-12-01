const tapEffects = {
  income: 'pay-fold',
  movement: 'expense-ink',
  settings: 'settings-rock',
  calendar: 'calendar-flip',
  breakdown: 'balance-focus',
  previous: 'calendar-left',
  next: 'calendar-right',
  current: 'calendar-home',
  commitment: 'bill-shift',
  'pay-commitment': 'payment-seal',
  'category-editor': 'category-tag',
  'new-fixed': 'fixed-anchor',
  'category-spend': 'category-add',
  'save-plan': 'plan-stamp',
  'reuse-plan': 'plan-copy',
  debts: 'debt-slide',
  extras: 'extra-drop',
  investment: 'investment-rise',
  'goal-editor': 'goal-launch',
  'goal-contribution': 'goal-deposit',
  'goal-link': 'goal-connect',
  'welcome-add-bill': 'welcome-plus',
  'welcome-remove-bill': 'welcome-remove',
  'welcome-previous': 'welcome-back',
  undo: 'undo-return',
  filter: 'filter-press',
}

export function attachMotion(root) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
  root.addEventListener('click', event => {
    if (reducedMotion.matches) return
    const control = event.target.closest('button')
    if (!control || control.disabled) return
    const effect = tapEffects[control.dataset.action] ||
      (control.type === 'submit' ? 'submit-press' : 'button-press')
    if (control.dataset.tap === effect) return
    control.dataset.tap = effect
    if (!tapEffects[control.dataset.action]) return

    requestAnimationFrame(() => {
      if (control.isConnected || reducedMotion.matches) return
      const { action, id } = control.dataset
      const replacement = [...root.querySelectorAll('button[data-action]')].find(button =>
        button.dataset.action === action && button.dataset.id === id && button.offsetWidth)
      const activeHeading = root.querySelector('dialog[open] h2') || root.querySelector('.page-head h1')
      const feedbackTarget = replacement || activeHeading
      if (feedbackTarget) feedbackTarget.dataset.tap = effect
    })
  }, true)
  root.addEventListener('animationend', event => {
    const element = event.target
    if (element.dataset?.tap === event.animationName) delete element.dataset.tap
  })
}
