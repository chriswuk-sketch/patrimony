import { monthLabelToSortKey, todayMonth } from './months.js'
import { mortgageSchedule } from './mortgage.js'
import { ownershipShare } from './ownership.js'

const sumValues = (items) => items.reduce((s, item) => s + (Number(item.value) || 0), 0)

// The month the saved figures belong to. A change is
// measured from the last month before it.
export function wealthMonth(wealth) {
  const month = String(wealth?.lastUpdated ?? '').slice(0, 7)
  return /^\d{4}-\d{2}$/.test(month) ? month : todayMonth()
}

// What is still owed. A balance of zero or none is taken as not entered yet while the
// repayment schedule says that something is owed: read as paid off, it would overstate
// both the equity and your share of it.
export function outstandingMortgage(wealth) {
  const residence = wealth.property.primaryResidence
  const saved = [wealth.liabilities?.mortgage?.balance, residence.mortgageBalance].map(Number).find((n) => n > 0)
  if (saved) return { balance: saved, estimated: false }

  const schedule = mortgageSchedule(residence, wealthMonth(wealth))
  const loan = Number(residence.deposit) > 0 ? Number(residence.purchasePrice) - Number(residence.deposit) : 0
  const owed = Math.max(schedule ? schedule.outstandingBalance : loan, 0) || 0
  const balance = Math.round(owed * 100) / 100
  return { balance, estimated: balance > 0 }
}

// Net wealth = cash + ISA + pension + your share of (property value − mortgage).
export function summariseWealth(wealth) {
  const residence = wealth.property.primaryResidence
  const cash = sumValues(wealth.cash.accounts)
  const isa = sumValues(wealth.isa.holdings)
  const pension = sumValues(wealth.pension.holdings)
  const homeValue = Number(residence.estimatedValue) || 0
  const { balance: mortgage, estimated: mortgageEstimated } = outstandingMortgage(wealth)
  const share = ownershipShare(residence, mortgage)
  const propertyEquity = share * (homeValue - mortgage)

  return {
    cash,
    isa,
    pension,
    share,
    homeValue,
    mortgage,
    mortgageEstimated,
    propertyEquity,
    accessible: cash + isa,
    lockedUp: pension + propertyEquity,
    netWorth: cash + isa + pension + propertyEquity,
  }
}

// Net wealth in three parts, each with its fraction of the whole. Equities are the
// investments and pensions together. A part that is empty or negative has no slice.
export function wealthBreakdown({ cash, isa, pension, propertyEquity }) {
  const parts = [
    { key: 'cash', name: 'Cash', value: cash },
    { key: 'housing', name: 'Housing', value: propertyEquity },
    { key: 'equities', name: 'Equities', value: isa + pension },
  ].filter((p) => p.value > 0)
  const total = parts.reduce((s, p) => s + p.value, 0)
  return parts.map((p) => ({ ...p, part: p.value / total }))
}

// The latest history entry from before the given 'YYYY-MM' month, or null.
export function previousEntry(history, month) {
  const [y, m] = month.split('-').map(Number)
  const currentKey = y * 12 + m - 1
  return history.findLast((d) => {
    const key = monthLabelToSortKey(d.month)
    return key > 0 && key < currentKey && Number.isFinite(d.netWorth)
  }) ?? null
}
