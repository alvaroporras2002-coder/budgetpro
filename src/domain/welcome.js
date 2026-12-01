import { planningPeriod } from './calendar.js'
import { budget } from './budget.js'
import { copyData, hasOwn } from './data.js'
import { money } from './money.js'

export const flexCategories = {
  food: 'Alimentación',
  transport: 'Transporte',
  leisure: 'Salidas',
}

export const priorities = {
  balance: { label: 'Equilibrar mis gastos y ahorro', weights: { food: 4, transport: 3, leisure: 2, savings: 3 } },
  save: { label: 'Ahorrar más', weights: { food: 4, transport: 3, leisure: 1, savings: 5 } },
  essentials: { label: 'Priorizar lo esencial', weights: { food: 6, transport: 5, leisure: 1, savings: 2 } },
}

export function hasFinancialData(state) {
  return ['incomes', 'extras', 'transactions', 'debts', 'goals'].some(key => state[key].length) ||
    ['plans', 'drafts', 'reviews'].some(key => Object.keys(state[key]).length) ||
    state.categories.some(category => category.amount?.minor)
}

export function needsWelcome(state) {
  return !state.settings.profile && !hasFinancialData(state)
}

export function shouldWelcome(state) {
  return !state.settings.welcomeSeen && needsWelcome(state)
}

export const normalizedName = name => name.trim().toLocaleLowerCase('es').normalize('NFC')

export function buildWelcome(state, input, date) {
  const next = copyData(state)
  const { profile, setup, commitments, spending } = input
  const previousPriority = next.settings.profile?.priority
  if (setup && !hasFinancialData(state)) {
    next.settings.currency = setup.currency
    next.settings.schedule = setup.schedule
    delete next.settings.scheduleChanges
    const period = planningPeriod(next.settings, date)
    if (setup.amount) next.incomes.push({
      id: period.start, date: period.start, received: true, frequency: setup.schedule.kind,
      amount: money(setup.amount, setup.currency),
    })
  }
  next.settings.profile = profile
  next.settings.onboarded = true
  next.settings.welcomeSeen = true
  const period = planningPeriod(next.settings, date)
  const labels = new Set([...next.categories.filter(item => item.mode === 'fixed' && item.amount?.minor),
    ...next.debts].map(item => normalizedName(item.name)))
  const currency = next.settings.currency
  const additions = commitments.filter(item => {
    const label = normalizedName(item.name)
    if (labels.has(label)) return false
    labels.add(label)
    return !next.categories.some(category => category.id === item.id)
  }).map(({ paid, ...item }) => ({ ...item, icon: 'tag', mode: 'fixed', startsOn: period.start, amount: money(item.amount, currency) }))
  next.categories.push(...additions)
  const hasPlan = next.drafts[period.start] || next.plans[period.start]
  if (hasPlan && additions.length) {
    const working = next.drafts[period.start] || copyData(next.plans[period.start].categories)
    next.drafts[period.start] = [...working, ...additions.filter(item => !working.some(category => category.id === item.id))]
  }
  if (previousPriority !== profile.priority && (previousPriority || profile.priority !== 'balance')) {
    const apply = category => {
      const weight = priorities[profile.priority]?.weights[category.id]
      if (category.id === 'savings' && category.mode === 'paused' && category.weight == null) category.mode = 'auto'
      if (category.mode === 'auto' && weight) category.weight = weight
    }
    next.categories.forEach(apply)
    if (hasPlan) {
      const working = next.drafts[period.start] || copyData(next.plans[period.start].categories)
      working.forEach(apply)
      next.drafts[period.start] = working
    }
  }
  const paidIds = new Set(commitments.filter(item => item.paid).map(item => item.id))
  if (additions.some(item => paidIds.has(item.id))) {
    const model = budget(next, period, { asOf: date })
    for (const item of additions.filter(item => paidIds.has(item.id))) {
      const matches = model.commitments.filter(commitment => commitment.categoryId === item.id)
      next.transactions.push({
        id: 'setup-paid:' + item.id, date, amount: item.amount, categoryId: item.id, label: item.name,
        type: 'expense', note: 'Marcado como pagado al configurar el presupuesto',
        commitmentId: matches.length === 1 ? matches[0].id : null,
      })
    }
  }
  for (const entry of spending) {
    if (!entry.amount || !hasOwn(flexCategories, entry.categoryId) || next.transactions.some(item => item.id === entry.id)) continue
    const original = next.categories.find(category => category.id === entry.categoryId)
    if (!original) {
      const template = { id: entry.categoryId, name: flexCategories[entry.categoryId], icon: 'tag',
        mode: 'auto', weight: priorities[profile.priority].weights[entry.categoryId] }
      next.categories.push(template)
      if (next.drafts[period.start] && !next.drafts[period.start].some(item => item.id === template.id)) {
        next.drafts[period.start].push(template)
      }
    }
    next.transactions.push({ id: entry.id, categoryId: entry.categoryId, date,
      type: 'expense', label: original?.name || flexCategories[entry.categoryId], note: 'Registrado en la configuración inicial',
      amount: money(entry.amount, currency) })
  }
  return next
}

export function welcomePreview(state, input, date) {
  const next = buildWelcome(state, input, date)
  return budget(next, planningPeriod(next.settings, date), { asOf: date })
}
