// Repayment mortgage maths. Assumes a fixed rate, level monthly payments and no overpayments.

export function monthsBetween(from, to) {
  const [fy, fm] = from.split('-').map(Number)
  const [ty, tm] = to.split('-').map(Number)
  return Math.max(0, (ty - fy) * 12 + (tm - fm))
}

export function monthlyRepayment(loan, annualRatePct, termYears) {
  const r = annualRatePct / 100 / 12
  const n = termYears * 12
  if (r === 0) return loan / n
  return loan * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1)
}

export function balanceAfter(loan, annualRatePct, termYears, paymentsMade) {
  const m = Math.min(Math.max(paymentsMade, 0), termYears * 12)
  return balanceWithPayment(loan, annualRatePct, monthlyRepayment(loan, annualRatePct, termYears), m)
}

// What is left of `balance` after a number of level monthly payments, never below zero.
export function balanceWithPayment(balance, annualRatePct, payment, months) {
  const r = annualRatePct / 100 / 12
  const left = r === 0
    ? balance - payment * months
    : balance * Math.pow(1 + r, months) - payment * (Math.pow(1 + r, months) - 1) / r
  return Math.max(0, left)
}

// Months are 'YYYY-MM'. The first payment falls in the month after purchase.
// Returns null when the mortgage details are incomplete.
export function mortgageSchedule(residence, asOfMonth) {
  const purchasePrice = Number(residence?.purchasePrice)
  const deposit = Number(residence?.deposit)
  const rate = Number(residence?.interestRate)
  const term = Number(residence?.mortgageTerm)
  const purchaseDate = residence?.purchaseDate
  if (!purchasePrice || !purchaseDate || !deposit || !rate || !term) return null

  const loanAmount = purchasePrice - deposit
  if (loanAmount <= 0) return null

  const paymentsMade = Math.min(monthsBetween(purchaseDate, asOfMonth), term * 12)
  const outstandingBalance = balanceAfter(loanAmount, rate, term, paymentsMade)
  return {
    loanAmount,
    paymentsMade,
    monthlyPayment: monthlyRepayment(loanAmount, rate, term),
    outstandingBalance,
    capitalRepaid: loanAmount - outstandingBalance,
  }
}

// The one monthly payment shown in the app: from the schedule when it is set up, else as typed.
export function currentPayment(wealth, asOfMonth) {
  const schedule = mortgageSchedule(wealth.property.primaryResidence, asOfMonth)
  return schedule ? schedule.monthlyPayment : Number(wealth.liabilities.mortgage.monthlyPayment) || 0
}
