import { copyData, hasOwn } from './data.js'
import { initialCategories, extraRules } from './budget.js'
import { expenseFrequencies, schedules, today, validDate } from './calendar.js'
import { currencies, MAX_CENTS } from './money.js'
import { priorities } from './welcome.js'

export const STORAGE_KEY = 'entre-pagos:v1'
export const VERSION = 1

export function freshState() {
  return {
    version: VERSION,
    settings: { currency: 'CRC', schedule: { kind: 'semi', anchor: today(), day: 30 },
      rate: null, rateDate: '', theme: 'system', onboarded: false },
    categories: copyData(initialCategories),
    debts: [], goals: [], incomes: [], extras: [], transactions: [], plans: {}, drafts: {}, reviews: {},
  }
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const integer = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max
const optional = (value, check) => value == null || check(value)
const isId = value => typeof value === 'string' && !['__proto__', 'prototype', 'constructor'].includes(value) && /^[\w:-]{1,128}$/.test(value)
const text = (value, max = 100) => typeof value === 'string' && value.trim().length > 0 && value.length <= max
const isCurrency = value => currencies.includes(value)
const validSchedule = schedule => isObject(schedule) && hasOwn(schedules, schedule.kind) &&
  validDate(schedule.anchor) && integer(schedule.day, 1, 31)
const validProfile = value => isObject(value) && typeof value.name === 'string' && value.name.length <= 35 &&
  hasOwn(priorities, value.priority)
const validChanges = value => Array.isArray(value) && value.every((item, index) =>
  isObject(item) && validDate(item.date) && validSchedule(item.schedule) && (!index || value[index - 1].date < item.date))
const due = value => value === 'last' || integer(value, 1, 31)
const isMoney = (value, floor = 0, limit = MAX_CENTS) => isObject(value) &&
  isCurrency(value.currency) && integer(value.minor, floor, limit)
const rate = value => Number.isFinite(value) && value >= 0.001 && value <= 100000
const icons = ['home', 'food', 'car', 'bolt', 'coffee', 'debt', 'target', 'tag', 'bag', 'heart', 'plane']
export const goalColors = ['clay', 'olive', 'ink', 'ochre']
const entry = value => isObject(value) && isId(value.id)
const named = value => entry(value) && text(value.name)
const modes = ['fixed', 'auto', 'paused']
const category = value => named(value) && icons.includes(value.icon) && modes.includes(value.mode) &&
  optional(value.amount, isMoney) && optional(value.due, due) &&
  optional(value.frequency, key => hasOwn(expenseFrequencies, key)) && optional(value.anchor, validDate) &&
  optional(value.startsOn, validDate) && optional(value.createdFrom, isId) &&
  (!value.frequency || value.frequency === 'monthly' || validDate(value.anchor)) &&
  (value.mode !== 'auto' || integer(value.weight, 1, 100)) &&
  (value.savings == null || typeof value.savings === 'boolean')
const debt = value => named(value) && isCurrency(value.currency) && typeof value.paused === 'boolean' &&
  optional(value.payment, amount => isMoney(amount) && amount.currency === value.currency) &&
  optional(value.balance, amount => isMoney(amount, 0, Number.MAX_SAFE_INTEGER) && amount.currency === value.currency) &&
  optional(value.apr, number => Number.isFinite(number) && number >= 0 && number <= 1000) &&
  optional(value.term, number => integer(number, 1, 600)) && optional(value.due, due)
const goal = value => named(value) && isMoney(value.target, 1) && isMoney(value.initial) &&
  value.target.currency === value.initial.currency && optional(value.deadline, validDate) &&
  goalColors.includes(value.color) && icons.includes(value.icon)
const income = value => entry(value) && validDate(value.date) && value.id === value.date &&
  isMoney(value.amount) && typeof value.received === 'boolean' && optional(value.frequency, key => hasOwn(schedules, key))
const allocation = (value, total) => isObject(value) &&
  ['shortfall', 'saving', 'debt', 'flexible'].every(key => integer(value[key], 0, total)) &&
  value.shortfall + value.saving + value.debt + value.flexible === total
const extra = value => named(value) && validDate(value.date) && isMoney(value.amount, 1) &&
  (value.mode === 'period' || (value.mode === 'split' && hasOwn(extraRules, value.rule) &&
    allocation(value.allocation, value.amount.minor)))
const transaction = value => entry(value) && validDate(value.date) && isMoney(value.amount, 1) &&
  ['expense', 'saving'].includes(value.type) && isId(value.categoryId) && text(value.label) &&
  typeof value.note === 'string' && value.note.length <= 240 &&
  ['commitmentId', 'debtId', 'goalId', 'extraId'].every(key => optional(value[key], isId)) &&
  optional(value.principal, amount => value.type === 'expense' && Boolean(value.debtId) && isMoney(amount)) &&
  !(value.commitmentId && value.extraId) && !(value.goalId && value.type !== 'saving') &&
  !(value.type === 'saving' && (value.debtId || value.extraId || value.commitmentId))

function collection(value, check) {
  return Array.isArray(value) && value.length <= 30000 && value.every(check) &&
    new Set(value.map(item => item.id)).size === value.length
}

function dictionary(value, check) {
  return isObject(value) && Object.entries(value).every(([key, item]) => validDate(key) && check(item))
}

export function validateState(value) {
  if (!isObject(value) || value.version !== VERSION) throw new Error('La versión del respaldo no es compatible.')
  const settings = value.settings
  const schedule = settings?.schedule
  const preferences = isObject(settings) && isCurrency(settings.currency) && validSchedule(schedule) &&
    optional(settings.scheduleChanges, validChanges) && optional(settings.profile, validProfile) &&
    optional(settings.welcomeSeen, value => typeof value === 'boolean') &&
    optional(settings.rate, rate) && (settings.rateDate === '' || validDate(settings.rateDate)) &&
    ['system', 'light', 'dark'].includes(settings.theme) && typeof settings.onboarded === 'boolean'
  const checks = { categories: category, debts: debt, goals: goal, incomes: income, extras: extra, transactions: transaction }
  const lists = Object.entries(checks).every(([key, check]) => collection(value[key], check))
  const planSummary = item => isObject(item) && isCurrency(item.currency) &&
    [item.projectedIncome, item.unassigned, item.shortfall].every(total => integer(total, 0, Number.MAX_SAFE_INTEGER)) &&
    collection(item.categories, row => named(row) && integer(row.planned, 0, Number.MAX_SAFE_INTEGER))
  const plans = dictionary(value.plans, item => isObject(item) && validDate(item.date) &&
    collection(item.categories, category) && optional(item.summary, planSummary))
  const drafts = dictionary(value.drafts, item => collection(item, category))
  const reviews = dictionary(value.reviews, item => isObject(item) && Object.entries(item).every(([key, status]) =>
    isId(key) && ['reviewed', 'setaside'].includes(status)))
  if (!preferences || !lists || !plans || !drafts || !reviews) throw new Error('El respaldo contiene datos inválidos.')
  return value
}

export function readStorage(storage) {
  const value = storage.getItem(STORAGE_KEY)
  return value ? validateState(JSON.parse(value)) : freshState()
}

export function writeStorage(storage, value) {
  storage.setItem(STORAGE_KEY, JSON.stringify(validateState(value)))
}

export async function readBackup(file) {
  if (file.size > 8_000_000) throw new Error('El respaldo supera 8 MB.')
  let value
  try {
    value = JSON.parse(await file.text())
  } catch {
    throw new Error('Selecciona un respaldo JSON válido.')
  }
  return validateState(value)
}

export function downloadBackup(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'entre-pagos-' + today() + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
