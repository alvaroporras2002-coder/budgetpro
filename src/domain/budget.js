import { contains, datesDue, daysBetween, expenseShare, longDate, monthOf, paydaysInMonth, periodFor, today } from './calendar.js'
import { allocate, convert, money } from './money.js'

export const extraRules = {
  smart: 'Inteligente',
  wealth: 'Patrimonio',
  debt: 'Reducir deuda',
}

export const initialCategories = [
  { id: 'housing', name: 'Vivienda', icon: 'home', mode: 'fixed' },
  { id: 'food', name: 'Alimentación', icon: 'food', mode: 'auto', weight: 4 },
  { id: 'transport', name: 'Transporte', icon: 'car', mode: 'auto', weight: 3 },
  { id: 'services', name: 'Servicios', icon: 'bolt', mode: 'fixed' },
  { id: 'leisure', name: 'Salidas', icon: 'coffee', mode: 'auto', weight: 2 },
  { id: 'debt', name: 'Deudas', icon: 'debt', mode: 'paused' },
  { id: 'savings', name: 'Ahorro', icon: 'target', mode: 'auto', weight: 3, savings: true },
]

export function debtBalance(debt, transactions) {
  const principal = transactions.reduce((sum, item) => item.debtId === debt.id ?
    sum + (item.principal?.minor || 0) : sum, 0)
  return debt.balance ? Math.max(0, debt.balance.minor - principal) : null
}

function occurrences(entry, isDebt, period, schedule) {
  const amount = isDebt ? entry.payment : entry.amount
  if (!amount?.minor || (entry.startsOn && period.end < entry.startsOn)) return []
  const prefix = (isDebt ? 'debt:' : 'fixed:') + entry.id + ':'
  const categoryId = isDebt ? 'debt' : entry.id
  const meta = { categoryId, name: entry.name, icon: isDebt ? 'debt' : entry.icon, debtId: isDebt ? entry.id : null }
  if (entry.due) return datesDue(period, entry.due).filter(date => !entry.startsOn || date >= entry.startsOn).map(date => ({
    ...meta, id: prefix + monthOf(date) + ':due', date, amount, reason: 'Vence el ' + longDate(date),
  }))
  if (entry.frequency && entry.frequency !== 'monthly') {
    const startsLater = entry.startsOn && entry.startsOn > period.start
    const covered = startsLater ? { ...period, start: entry.startsOn } : period
    const part = expenseShare(amount.minor, entry.frequency, entry.anchor, covered)
    return [{ ...meta, id: prefix + period.start, date: null, amount: money(part, amount.currency),
      reason: 'Reserva prorrateada para este cobro' }]
  }
  const nominal = periodFor(schedule, period.start)
  const dates = paydaysInMonth(schedule, monthOf(nominal.start))
  const index = dates.indexOf(nominal.start)
  const share = allocate(amount.minor, dates.map(() => 1))[index] || 0
  const length = daysBetween(nominal.start, nominal.next)
  const part = Math.floor(share * daysBetween(nominal.start, period.next) / length) -
    Math.floor(share * daysBetween(nominal.start, period.start) / length)
  return [{ ...meta, id: prefix + period.start, date: null, amount: money(part, amount.currency),
    reason: 'Reserva ' + (index + 1) + ' de ' + dates.length + ' de este mes' }]
}

export function budget(state, period, options = {}) {
  const asOf = options.asOf || today()
  const currency = options.currency || state.settings.currency
  const rate = options.rate ?? state.settings.rate
  let missingConversion = false
  const otherCurrencies = new Set()
  const value = amount => {
    if (!amount) return 0
    const result = convert(amount.minor, amount.currency, currency, rate)
    if (result === null || !Number.isSafeInteger(result)) {
      if (amount.minor) {
        missingConversion = true
        otherCurrencies.add(amount.currency)
      }
      return 0
    }
    return result
  }
  const start = period.start
  const savedCategories = state.drafts[start] || state.plans[start]?.categories
  const additions = savedCategories ? state.categories.filter(category =>
    category.createdFrom && category.startsOn <= period.end && !savedCategories.some(item => item.id === category.id)) : []
  const categories = savedCategories ? [...savedCategories, ...additions] : state.categories
  const schedule = period.schedule || state.settings.schedule
  const rows = categories.map(category => category.id === 'savings' && category.mode === 'paused' && category.weight == null ?
    { ...category, mode: 'auto', weight: 3 } : category)
  const activeDebts = state.debts.filter(debt => !debt.paused && debtBalance(debt, state.transactions) !== 0)
  const commitments = [
    ...rows.filter(category => category.mode === 'fixed' && !category.savings)
      .flatMap(category => occurrences(category, false, period, schedule)),
    ...state.debts.flatMap(debt => {
      const items = occurrences(debt, true, period, schedule)
      if (activeDebts.includes(debt)) return items
      if (debt.paused) return []
      return items.filter(item => state.transactions.some(tx => tx.commitmentId === item.id))
        .map(item => ({ ...item, settledDebt: true }))
    }),
  ].map(item => {
    const expected = value(item.amount)
    const linkedPayments = state.transactions.filter(tx => tx.commitmentId === item.id && tx.type === 'expense' && tx.date <= asOf)
    const paid = linkedPayments.reduce((sum, tx) => sum + value(tx.amount), 0)
    const paidInOriginal = linkedPayments.reduce((sum, tx) =>
      sum + (convert(tx.amount.minor, tx.amount.currency, item.amount.currency, rate) || 0), 0)
    return {
      ...item, expected, paid, paidInOriginal,
      pending: item.settledDebt ? 0 : Math.max(0, expected - paid),
      pendingInOriginal: item.settledDebt ? 0 : Math.max(0, item.amount.minor - paidInOriginal),
    }
  }).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))
  if (!rows.some(category => category.id === 'debt') && commitments.some(item => item.debtId)) {
    rows.push({ id: 'debt', name: 'Deudas', icon: 'debt', mode: 'paused' })
  }

  const income = state.incomes.filter(item => contains(period, item.date))
  const extras = state.extras.filter(item => contains(period, item.date))
  const transactions = state.transactions.filter(item => contains(period, item.date) && item.date <= asOf)
  const sum = list => list.reduce((total, item) => total + value(item.amount), 0)
  const receivedIncome = sum(income.filter(item => item.received && item.date <= asOf))
  const plannedIncome = sum(income)
  const receivedExtra = sum(extras.filter(item => item.date <= asOf))
  const totalExtra = sum(extras)
  const received = receivedIncome + receivedExtra
  const projectedIncome = plannedIncome + totalExtra
  const separated = extras.filter(item => item.mode === 'split').map(item => {
    const { shortfall, saving, debt, flexible } = item.allocation
    const amount = value(item.amount)
    const [cover, savings, debtShare, flexibleShare] = allocate(amount, [shortfall, saving, debt, flexible])
    return { id: item.id, date: item.date, amount, cover, savings, debtShare, flexibleShare }
  })
  const confirmed = separated.filter(item => item.date <= asOf)
  const splitTotal = (items, key) => items.reduce((total, item) => total + item[key], 0)
  const pendingExtraDebt = confirmed.reduce((total, item) => {
    const paid = sum(state.transactions.filter(tx => tx.extraId === item.id && tx.date <= asOf))
    return total + Math.max(0, item.debtShare - paid)
  }, 0)
  const useInPlan = projectedIncome - splitTotal(separated, 'amount') + splitTotal(separated, 'cover')

  const budgets = rows.map(category => {
    const fixed = commitments.filter(item => item.categoryId === category.id)
    const savingsReserve = category.savings && category.mode === 'fixed' ?
      occurrences(category, false, period, schedule).reduce((total, item) => total + value(item.amount), 0) : 0
    return {
      ...category,
      planned: fixed.reduce((total, item) => total + item.expected, savingsReserve),
      actual: sum(transactions.filter(item => item.categoryId === category.id)),
      percentage: 0,
      review: state.reviews[start]?.[category.id] || '',
    }
  })
  const initiallyAssigned = budgets.reduce((total, item) => total + item.planned, 0)
  const automatic = budgets.filter(category => category.mode === 'auto')
  const weights = automatic.map(category => category.weight)
  const weightTotal = weights.reduce((total, weight) => total + weight, 0)
  const remaining = Math.max(0, useInPlan - initiallyAssigned)
  const shares = allocate(remaining, weights)
  automatic.forEach((item, index) => {
    item.planned += shares[index]
    item.percentage = (item.weight / weightTotal) * 100
  })

  const expenses = sum(transactions.filter(item => item.type === 'expense'))
  const saved = sum(transactions.filter(item => item.type === 'saving'))
  const spendingByCategory = new Map()
  for (const item of transactions) {
    if (item.type === 'expense' && !spendingByCategory.has(item.categoryId)) {
      spendingByCategory.set(item.categoryId, { name: item.label, total: 0 })
    }
    if (item.type === 'expense') spendingByCategory.get(item.categoryId).total += value(item.amount)
  }
  const reserved = commitments.reduce((total, item) => total + item.pending, 0)
  const fixedSaving = budgets.filter(item => item.savings && item.mode === 'fixed').reduce((total, item) => total + item.planned, 0)
  const plannedSaving = budgets.filter(category => category.savings).reduce((total, item) => total + item.planned, 0)
  const confirmedPlanIncome = received - splitTotal(confirmed, 'amount') + splitTotal(confirmed, 'cover')
  const confirmedShares = allocate(Math.max(0, confirmedPlanIncome - initiallyAssigned), weights)
  const availablePlanSavings = automatic.reduce((total, item, index) =>
    total + (item.savings ? confirmedShares[index] : 0), fixedSaving)
  const pendingSaving = Math.max(0, availablePlanSavings + splitTotal(confirmed, 'savings') - saved)
  const separatedSavings = splitTotal(separated, 'savings')
  const separatedDebt = splitTotal(separated, 'debtShare')
  const assigned = initiallyAssigned + (weightTotal ? remaining : 0) + separatedSavings + separatedDebt + splitTotal(separated, 'flexibleShare')
  const commitmentShortfall = Math.max(0, reserved - Math.max(0, useInPlan - expenses - saved))

  return {
    currency, otherCurrencies: [...otherCurrencies], missingConversion, period, categories: budgets, commitments, activeDebts,
    income, extras, transactions, received, receivedIncome, receivedExtra, projectedIncome, expenses, saved, reserved,
    pendingSaving, pendingExtraDebt, plannedSaving: plannedSaving + separatedSavings,
    plannedDebt: commitments.filter(item => item.debtId || item.categoryId === 'debt')
      .reduce((total, item) => total + item.expected, separatedDebt),
    plannedFixed: commitments.filter(item => !item.debtId && item.categoryId !== 'debt')
      .reduce((total, item) => total + item.expected, 0),
    available: received - expenses - saved - reserved - pendingSaving - pendingExtraDebt,
    unassigned: Math.max(0, projectedIncome - assigned),
    shortfall: Math.max(0, assigned - projectedIncome), commitmentShortfall, spendingByCategory,
  }
}

export function extraAllocation(total, rule, activeDebt, shortfall) {
  const cover = rule === 'smart' ? Math.min(total, Math.max(0, shortfall)) : 0
  const weights = {
    smart: activeDebt ? [40, 30, 30] : [60, 0, 40],
    wealth: [70, 0, 30],
    debt: activeDebt ? [25, 75, 0] : [100, 0, 0],
  }
  const [saving, debt, flexible] = allocate(total - cover, weights[rule])
  return { shortfall: cover, saving, debt, flexible }
}

export function goalProgress(goal, state, asOf = today()) {
  const { currency, minor: target } = goal.target
  let missingConversion = false
  const contributions = state.transactions.filter(item => item.goalId === goal.id && item.type === 'saving' && item.date <= asOf)
  const total = contributions.reduce((sum, item) => {
    const amount = convert(item.amount.minor, item.amount.currency, currency, state.settings.rate)
    if (amount === null) missingConversion = true
    return sum + (amount || 0)
  }, goal.initial.minor)
  const remaining = Math.max(0, target - total)
  const months = goal.deadline ? Math.max(1, Math.ceil(daysBetween(asOf, goal.deadline) / 30.44)) : 0
  return { total, remaining, currency, ratio: Math.min(1, total / target), contribution: months ? Math.ceil(remaining / months) : null,
    missingConversion }
}
