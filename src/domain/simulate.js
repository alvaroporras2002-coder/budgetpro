const LIMIT = 600

export function debtProjection(debts, extra = 0, method = 'avalanche') {
  if (!debts.length || debts.some(debt => debt.payment == null || debt.balance == null || debt.apr == null)) {
    return { status: 'missing' }
  }
  const loans = debts.filter(debt => debt.balance > 0).map(debt => ({ ...debt }))
  if (!loans.length) return { status: 'paid', months: 0, interest: 0 }
  const monthlyBudget = loans.reduce((total, loan) => total + loan.payment, extra)
  let interest = 0
  for (let month = 1; month <= LIMIT; month++) {
    let remainder = monthlyBudget
    let uncoveredInterest = false
    for (const loan of loans) {
      if (!loan.balance) continue
      const charge = Math.round(loan.balance * (loan.apr / 1200))
      interest += charge
      loan.balance += charge
      const minimum = Math.min(loan.balance, loan.payment)
      loan.balance -= minimum
      remainder -= minimum
      loan.uncovered = charge > 0 && charge >= minimum ? charge - minimum + 1 : 0
    }
    const active = loans.filter(loan => loan.balance > 0).sort((a, b) => method === 'snowball' ?
      a.balance - b.balance || b.apr - a.apr : b.apr - a.apr || a.balance - b.balance)
    for (const loan of active) {
      const payment = Math.min(loan.balance, remainder)
      loan.balance -= payment
      remainder -= payment
      if (payment < loan.uncovered && loan.balance > 0) uncoveredInterest = true
    }
    if (loans.every(loan => !loan.balance)) return { status: 'paid', months: month, interest }
    if (uncoveredInterest) return { status: 'interest' }
  }
  return { status: 'horizon' }
}

export function investment(initial, monthly, years, rate) {
  const months = years * 12
  const monthlyRate = (1 + rate / 100) ** (1 / 12) - 1
  let balance = initial
  for (let month = 0; month < months; month++) balance = balance * (1 + monthlyRate) + monthly
  const contributions = initial + monthly * months
  const total = Math.round(balance)
  return { total, contributions, profit: total - contributions }
}
