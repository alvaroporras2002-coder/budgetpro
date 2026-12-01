import { goalProgress } from './budget.js'

export const milestones = [25, 50, 75, 100]
export const lastMilestone = ratio => milestones.filter(percent => percent <= ratio * 100).pop()

export function nextMilestone(ratio) {
  return milestones.find(percent => ratio * 100 < percent)
}

export function milestoneReached(previous, next) {
  const before = new Map(previous.goals.map(goal => [goal.id, goal]))
  let highest
  for (const goal of next.goals) {
    const oldGoal = before.get(goal.id)
    if (oldGoal && (oldGoal.target.minor !== goal.target.minor || oldGoal.target.currency !== goal.target.currency ||
        previous.settings.rate !== next.settings.rate)) continue
    const from = oldGoal ? goalProgress(oldGoal, previous).ratio : 0
    const to = goalProgress(goal, next).ratio
    const milestone = nextMilestone(from)
    if (!milestone || to * 100 < milestone) continue
    const percent = lastMilestone(to)
    if (!highest || percent > highest.percent) highest = { name: goal.name, percent }
  }
  return highest
}
