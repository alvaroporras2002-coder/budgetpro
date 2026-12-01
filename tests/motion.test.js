import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { milestoneReached, nextMilestone } from '../src/domain/milestones.js'

const money = minor => ({ minor, currency: 'CRC' })
const goal = { id: 'travel', name: 'Viaje', target: money(10000), initial: money(0) }
const state = (minor, selectedGoal = goal) => ({
  goals: [selectedGoal],
  settings: { rate: null },
  transactions: [{ goalId: goal.id, type: 'saving', date: '2001-01-01', amount: money(minor) }],
})

test('milestones recognize a new crossing and return the highest reached', () => {
  assert.equal(nextMilestone(.999), 100)
  assert.equal(nextMilestone(1), undefined)
  assert.deepEqual(milestoneReached(state(0), state(2500)), { name: 'Viaje', percent: 25 })
  assert.deepEqual(milestoneReached(state(3200), state(8000)), { name: 'Viaje', percent: 75 })
  assert.deepEqual(milestoneReached(state(8000), state(15000)), { name: 'Viaje', percent: 100 })
  assert.equal(milestoneReached(state(7400), state(7400)), undefined)
  assert.equal(milestoneReached(state(8000), state(2000)), undefined)
  assert.equal(milestoneReached(state(4000), state(4000, { ...goal, target: money(5000) })), undefined)
})

test('the motion catalog has at least 50 unique effects, all bound to UI rules', async () => {
  const css = await readFile(new URL('../src/styles/motion.css', import.meta.url), 'utf8')
  const definitions = [...css.matchAll(/@keyframes ([\w-]+)/g)].map(([, name]) => name)
  const selectors = css.replace(/@keyframes [\w-]+/g, '')
  assert.ok(definitions.length >= 50)
  assert.equal(new Set(definitions).size, definitions.length)
  for (const name of definitions) assert.ok(selectors.includes(name), name)
  assert.match(css, /prefers-reduced-motion: reduce/)
})
