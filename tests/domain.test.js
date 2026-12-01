import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addDays, datesDue, paydaysInMonth, periodFor, validDate } from '../src/domain/calendar.js'
import { budget, debtBalance, extraAllocation, goalProgress } from '../src/domain/budget.js'
import { allocate, convert, money, parseMinor } from '../src/domain/money.js'
import { debtProjection, investment } from '../src/domain/simulate.js'
import { freshState, readStorage, validateState, writeStorage } from '../src/domain/storage.js'

const crc = minor => money(minor, 'CRC')
const now = '2028-02-17'
function stateForMonth() {
  const state = freshState()
  state.settings.schedule = { kind: 'semi', anchor: now, day: 30 }
  state.incomes.push({ id: '2028-02-15', date: '2028-02-15', amount: crc(10000), received: true })
  state.categories = [{ id: 'housing', name: 'Alquiler', mode: 'fixed', icon: 'home', due: 20, amount: crc(5500) }]
  return state
}
const model = (state, date = now) => budget(state, periodFor(state.settings.schedule, date), { asOf: now })

test('five weekly paydays split a month exactly with independent cents', () => {
  const state = stateForMonth()
  state.settings.schedule = { kind: 'weekly', anchor: '2028-09-01', day: 30 }
  state.categories[0].amount = crc(5503)
  state.categories[0].due = null
  const dates = paydaysInMonth(state.settings.schedule, '2028-09')
  assert.deepEqual(dates, ['2028-09-01', '2028-09-08', '2028-09-15', '2028-09-22', '2028-09-29'])
  const shares = dates.map(date => model(state, date).reserved)
  assert.deepEqual(shares, [1101, 1101, 1101, 1100, 1100])
  assert.equal(shares.reduce((sum, share) => sum + share, 0), 5503)
})

test('leap February, end of month, and fixed intervals', () => {
  const semi = { kind: 'semi' }
  assert.deepEqual(paydaysInMonth(semi, '2028-02'), ['2028-02-15', '2028-02-29'])
  assert.deepEqual(paydaysInMonth(semi, '2027-02'), ['2027-02-15', '2027-02-28'])
  assert.equal(periodFor({ kind: 'monthly', day: 31 }, '2028-03-01').start, '2028-02-29')
  assert.deepEqual(datesDue(periodFor(semi, '2028-02-28'), 'last'), [])
  assert.deepEqual(datesDue(periodFor(semi, '2028-02-29'), 'last'), ['2028-02-29'])
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  assert.equal(validDate('2027-02-29'), false)
  assert.equal(periodFor({ kind: 'every14', anchor: '2028-02-01' }, '2028-02-15').next, '2028-02-29')
  assert.equal(periodFor({ kind: 'every15', anchor: '2028-03-01' }, '2028-02-29').start, '2028-02-15')
})

test('a partial, edited or removed commitment payment replaces its matching reserve', () => {
  const state = stateForMonth()
  const original = model(state)
  assert.equal(original.available, 4500)
  const movement = { id: 'test', commitmentId: original.commitments[0].id, categoryId: 'housing',
    date: now, type: 'expense', label: 'Alquiler', note: '', amount: crc(2000) }
  state.transactions.push(movement)
  assert.equal(model(state).reserved, 3500)
  assert.equal(model(state).available, 4500)
  movement.amount = crc(6050)
  assert.equal(model(state).reserved, 0)
  assert.equal(model(state).available, 3950)
  state.transactions = []
  assert.equal(model(state).available, original.available)
  assert.equal(model(state, '2028-02-29').reserved, 0)
})

test('an early payment counts in its cash period and clears the linked later reserve', () => {
  const state = stateForMonth()
  const original = model(state)
  state.transactions.push({ commitmentId: original.commitments[0].id, categoryId: 'housing',
    date: '2028-02-14', type: 'expense', amount: crc(5500) })
  assert.equal(model(state).reserved, 0)
  assert.equal(model(state).expenses, 0)
  assert.equal(model(state, '2028-02-14').expenses, 5500)
})

test('planned income funds the estimated plan, confirmed income funds actual availability', () => {
  const state = stateForMonth()
  state.incomes[0].received = false
  state.categories.push({ id: 'savings', name: 'Ahorro', mode: 'auto', savings: true, weight: 1 })
  assert.equal(model(state).projectedIncome, 10000)
  assert.equal(model(state).received, 0)
  assert.equal(model(state).plannedSaving, 4500)
  assert.equal(model(state).available, -5500)
})

test('automatic savings use the confirmed share with a partial funding estimate', () => {
  const state = stateForMonth()
  state.categories.push({ id: 'savings', name: 'Ahorro', mode: 'auto', savings: true, weight: 1 },
    { id: 'food', name: 'Comida', mode: 'auto', weight: 1 })
  state.extras.push({ id: 'upcoming', date: '2028-02-20', amount: crc(9000), mode: 'period' })
  assert.equal(model(state).plannedSaving, 6750)
  assert.equal(model(state).pendingSaving, 2250)
})

test('the extra rules preserve cents and affect received income only once', () => {
  assert.deepEqual(extraAllocation(901, 'smart', true, 201), { shortfall: 201, saving: 280, debt: 210, flexible: 210 })
  assert.deepEqual(extraAllocation(901, 'debt', false, 351), { shortfall: 0, saving: 901, debt: 0, flexible: 0 })
  assert.deepEqual(extraAllocation(901, 'wealth', true, 351), { shortfall: 0, saving: 631, debt: 0, flexible: 270 })
  const state = stateForMonth()
  const extra = { id: 'bonus', date: now, amount: crc(1000), mode: 'split', rule: 'smart', allocation: extraAllocation(1000, 'smart', true, 0) }
  state.extras.push(extra)
  assert.equal(model(state).received, 11000)
  assert.equal(model(state).pendingSaving, 400)
  assert.equal(model(state).pendingExtraDebt, 300)
  assert.equal(model(state).available, 4800)
  state.transactions.push({ extraId: extra.id, debtId: 'credit', categoryId: 'debt', type: 'expense', date: now, amount: crc(100) })
  assert.equal(model(state).pendingExtraDebt, 200)
  assert.equal(model(state).available, 4800)
  extra.mode = 'period'
  assert.equal(model(state).received, 11000)
  assert.equal(model(state).available, 5400)
})

test('a goal uses an existing savings movement without charging a second contribution', () => {
  const state = stateForMonth()
  const goal = { id: 'goal', name: 'Meta', target: crc(6000), initial: crc(1000), deadline: '2028-05-20' }
  state.transactions.push({ categoryId: 'savings', type: 'saving', date: now, amount: crc(1300), goalId: goal.id })
  assert.equal(model(state).saved, 1300)
  assert.equal(model(state).available, 3200)
  assert.equal(goalProgress(goal, state, now).total, 2300)
})

test('debt principal responds to changes and accepts explicit zero interest', () => {
  const debt = { id: 'credit', balance: crc(12000) }
  assert.equal(debtBalance(debt, [{ debtId: 'credit', principal: crc(3000) }]), 9000)
  const loan = { balance: 12000, payment: 1000, apr: 0 }
  assert.deepEqual(debtProjection([loan]), { status: 'paid', months: 12, interest: 0 })
  assert.equal(debtProjection([loan], 1000, 'snowball').months, 6)
  assert.equal(debtProjection([{ ...loan, apr: null }]).status, 'missing')
  assert.equal(debtProjection([{ ...loan, apr: 120 }]).status, 'interest')
  assert.equal(debtProjection([{ balance: 60001, payment: 100, apr: 0 }]).status, 'horizon')
})

test('changing display currencies never rewrites money', () => {
  const state = stateForMonth()
  state.settings.currency = 'USD'
  assert.equal(model(state).missingConversion, true)
  state.settings.rate = 500
  assert.equal(model(state).received, 20)
  assert.equal(model(state).available, 9)
  assert.deepEqual(state.incomes[0].amount, crc(10000))
  assert.equal(convert(200, 'USD', 'CRC', 500), 100000)
  assert.equal(parseMinor('100,50'), 10050)
  assert.equal(parseMinor('100.005'), null)
  assert.equal(allocate(10003, [2, 3, 4]).reduce((sum, item) => sum + item, 0), 10003)
})

test('backups validate before storage and reject duplicate periods and malformed nested records', () => {
  const memory = new Map()
  const storage = { getItem: key => memory.get(key), setItem: (key, value) => memory.set(key, value) }
  const state = stateForMonth()
  writeStorage(storage, state)
  assert.deepEqual(readStorage(storage), state)
  state.incomes.push(state.incomes[0])
  assert.throws(() => writeStorage(storage, state), /datos inválidos/)
  assert.equal(readStorage(storage).incomes.length, 1)
  const malformed = { ...freshState(), version: 77 }
  assert.throws(() => validateState(malformed), /versión/)
})

test('investment projection keeps deposits distinct from hypothetical returns', () => {
  assert.deepEqual(investment(5000, 1000, 1, 0), { total: 17000, contributions: 17000, profit: 0 })
  const result = investment(3000, 1000, 3, 8)
  assert.equal(result.total, result.contributions + result.profit)
  assert.ok(result.profit > 0)
})

test('a due-day edit keeps the monthly payment linked and preserves its original currency', () => {
  const state = stateForMonth()
  state.categories[0].amount = money(15000, 'USD')
  const initial = model(state).commitments[0]
  state.transactions.push({ commitmentId: initial.id, categoryId: 'housing', type: 'expense', date: now, amount: money(5000, 'USD') })
  state.categories[0].due = 25
  const edited = model(state).commitments[0]
  assert.equal(edited.id, initial.id)
  assert.equal(edited.paidInOriginal, 5000)
  assert.equal(edited.pendingInOriginal, 10000)
  assert.equal(edited.pending, 0)
  assert.equal(model(state).missingConversion, true)
})

test('a new pay frequency keeps previous periods and clips the transition at the change date', async () => {
  const { planningPeriod, scheduleForReceipt, withScheduleChange } = await import('../src/domain/calendar.js')
  const state = stateForMonth()
  const date = '2028-02-17'
  const newSchedule = scheduleForReceipt(state.settings.schedule, 'weekly', date)
  state.settings = withScheduleChange(state.settings, newSchedule, date)
  assert.equal(planningPeriod(state.settings, '2028-02-16').start, '2028-02-15')
  assert.equal(planningPeriod(state.settings, '2028-02-16').next, date)
  assert.equal(planningPeriod(state.settings, date).start, date)
  assert.equal(planningPeriod(state.settings, date).next, '2028-02-24')
  assert.equal(budget(state, planningPeriod(state.settings, '2028-02-16'), { asOf: now }).received, 10000)
  assert.doesNotThrow(() => validateState(state))
})

test('recurring nonmonthly expenses prorate without losing cents', async () => {
  const { expenseShare } = await import('../src/domain/calendar.js')
  const first = { start: '2028-02-15', next: '2028-02-22' }
  const second = { start: '2028-02-22', next: '2028-02-29' }
  assert.equal(expenseShare(10001, 'every14', first.start, first), 5000)
  assert.equal(expenseShare(10001, 'every14', first.start, second), 5001)
  assert.equal(expenseShare(1201, 'weekly', first.start, { start: first.start, next: second.next }), 2402)
  assert.equal(expenseShare(8003, 'semi', first.start, { start: '2028-02-01', next: '2028-02-29' }), 15473)
})

test('the default split covers fixed obligations first and assigns the rest by editable priorities', () => {
  const state = freshState()
  state.settings.schedule = { kind: 'semi', anchor: now, day: 15 }
  state.incomes.push({ id: '2028-02-15', date: '2028-02-15', amount: crc(24000000), received: true })
  state.categories[0].amount = crc(8500000)
  state.categories[0].due = 20
  let result = model(state)
  assert.equal(result.plannedFixed, 8500000)
  assert.equal(result.plannedSaving, 3875000)
  assert.equal(result.categories.reduce((sum, item) => sum + item.planned, 0), 24000000)
  state.incomes[0].amount = crc(100)
  result = model(state)
  assert.equal(result.plannedSaving, 0)
  assert.equal(result.shortfall, 8499900)
})

test('a new recurring expense does not reserve again in the period where its first payment was recorded', async () => {
  const { planningPeriod } = await import('../src/domain/calendar.js')
  const state = stateForMonth()
  const entry = { id: 'wifi', name: 'Internet', icon: 'bolt', mode: 'fixed', amount: crc(1000),
    frequency: 'monthly', anchor: now, startsOn: '2028-02-29', createdFrom: 'transaction-1' }
  state.categories.push(entry)
  state.plans['2028-02-29'] = { date: now, categories: [] }
  assert.equal(model(state).commitments.some(item => item.categoryId === entry.id), false)
  const plan = budget(state, planningPeriod(state.settings, '2028-02-29'), { asOf: now })
  assert.equal(plan.commitments.find(item => item.categoryId === entry.id).pending, 500)
})
