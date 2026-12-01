import test from 'node:test'
import assert from 'node:assert/strict'
import { budget } from '../src/domain/budget.js'
import { planningPeriod } from '../src/domain/calendar.js'
import { freshState, validateState } from '../src/domain/storage.js'
import { buildWelcome, needsWelcome, shouldWelcome, welcomePreview } from '../src/domain/welcome.js'

const now = '2028-02-17'
const schedule = { kind: 'semi', anchor: now, day: 15 }
const fixed = { id: 'rent', name: 'Alquiler', amount: 8000000, frequency: 'monthly', due: 20, anchor: now }
const answers = {
  profile: { name: 'Ana', priority: 'save' },
  setup: { schedule, currency: 'CRC', amount: 24000000 },
  commitments: [fixed],
  spending: [{ id: 'food-test', categoryId: 'food', amount: 1200000 }],
}

test('the welcome preview builds the actual initial budget without modifying the source', () => {
  const source = freshState()
  assert.equal(shouldWelcome(source), true)
  const preview = welcomePreview(source, answers, now)
  const saved = validateState(buildWelcome(source, answers, now))
  const model = budget(saved, planningPeriod(saved.settings, now), { asOf: now })
  assert.equal(source.incomes.length, 0)
  assert.equal(source.transactions.length, 0)
  assert.equal(shouldWelcome(saved), false)
  assert.equal(model.received, 24000000)
  assert.equal(model.reserved, 8000000)
  assert.equal(model.expenses, 1200000)
  assert.equal(model.plannedSaving, 6153846)
  assert.equal(model.available, preview.available)
  assert.equal(saved.settings.profile.name, 'Ana')
})

test('a fixed bill marked paid becomes one linked expense and clears its open reserve', () => {
  const state = freshState()
  const paid = { ...answers, commitments: [{ ...fixed, paid: true }], spending: [] }
  const saved = validateState(buildWelcome(state, paid, now))
  const model = budget(saved, planningPeriod(saved.settings, now), { asOf: now })
  assert.equal(model.reserved, 0)
  assert.equal(model.expenses, fixed.amount)
  assert.equal(saved.transactions.length, 1)
  assert.equal(saved.transactions[0].commitmentId, model.commitments[0].id)
  assert.equal(model.available, welcomePreview(state, { ...paid, commitments: [fixed] }, now).available)
})

test('continuing later preserves the current data and does not duplicate a known fixed bill', () => {
  const initial = buildWelcome(freshState(), answers, now)
  const repeated = buildWelcome(initial, {
    ...answers, commitments: [{ ...fixed, id: 'another', name: ' ALQUILER ' }], spending: [],
    setup: { schedule: { ...schedule, kind: 'weekly' }, currency: 'USD', amount: 50 },
  }, now)
  assert.deepEqual(repeated.incomes, initial.incomes)
  assert.deepEqual(repeated.transactions, initial.transactions)
  assert.deepEqual(repeated.categories, initial.categories)
  assert.equal(repeated.settings.currency, 'CRC')
})

test('an empty budget with a legacy onboarding flag still opens the welcome', () => {
  const state = freshState()
  state.settings.onboarded = true
  assert.equal(shouldWelcome(state), true)
  state.settings.welcomeSeen = true
  assert.equal(shouldWelcome(state), false)
  assert.equal(needsWelcome(state), true)
  delete state.settings.welcomeSeen
  state.categories[0].amount = { minor: 500, currency: 'CRC' }
  assert.equal(shouldWelcome(state), false)
  assert.equal(needsWelcome(state), false)
})

test('completing a previously skipped welcome saves the profile and keeps it seen', () => {
  const state = freshState()
  state.settings.welcomeSeen = true
  const next = validateState(buildWelcome(state, answers, now))
  assert.equal(next.settings.welcomeSeen, true)
  assert.equal(shouldWelcome(next), false)
  assert.equal(needsWelcome(next), false)
})

test('new fixed bills start with the selected period and leave prior periods untouched', () => {
  const saved = buildWelcome(freshState(), answers, now)
  const earlier = '2028-01-19'
  const model = budget(saved, planningPeriod(saved.settings, earlier), { asOf: now })
  assert.equal(model.commitments.length, 0)
})
