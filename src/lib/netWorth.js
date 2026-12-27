import { monthLabelToSortKey, todayMonth } from './months.js'
import { ownershipShare } from './ownership.js'

const sumValues = (items) => items.reduce((s, item) => s + (Number(item.value) || 0), 0)

// The month the saved figures belong to. A change is
// measured from the last month before it.
export function wealthMonth(wealth) {
  const month = String(wealth?.lastUpdated ?? '').slice(0, 7)
  return /^\d{4}-\d{2}$/.test(month) ? month : todayMonth()
}

// Net wealth = cash + ISA + pension + your share of (property value − mortgage).
export function summariseWealth(wealth) {
  const residence = wealth.property.primaryResidence
  const cash = sumValues(wealth.cash.accounts)
  const isa = sumValues(wealth.isa.holdings)
  const pension = sumValues(wealth.pension.holdings)
  const homeValue = Number(residence.estimatedValue) || 0
  const mortgage = Number(wealth.liabilities.mortgage.balance) || 0
  const share = ownershipShare(residence, mortgage)
  const propertyEquity = share * (homeValue - mortgage)

  return {
    cash,
    isa,
    pension,
    share,
    homeValue,
    mortgage,
    propertyEquity,
    accessible: cash + isa,
    lockedUp: pension + propertyEquity,
    netWorth: cash + isa + pension + propertyEquity,
  }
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
