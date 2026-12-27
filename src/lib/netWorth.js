import { monthLabelToSortKey } from './months.js'

const sumValues = (items) => items.reduce((s, item) => s + (Number(item.value) || 0), 0)

// Net wealth = cash + ISA + pension + property value − mortgage.
export function summariseWealth(wealth) {
  const residence = wealth.property.primaryResidence
  const cash = sumValues(wealth.cash.accounts)
  const isa = sumValues(wealth.isa.holdings)
  const pension = sumValues(wealth.pension.holdings)
  const propertyValue = Number(residence.estimatedValue) || 0
  const totalAssets = cash + isa + pension + propertyValue
  const totalLiabilities = Number(wealth.liabilities.mortgage.balance) || 0

  return {
    cash,
    isa,
    pension,
    propertyEquity: propertyValue - (Number(residence.mortgageBalance) || 0),
    totalAssets,
    totalLiabilities,
    netWorth: totalAssets - totalLiabilities,
  }
}

// Change since the latest history entry from before the current month, so it means the same
// before and after this month's update. Null when there is no earlier entry.
export function changeSincePrevious(netWorth, history, now) {
  const currentKey = now.getFullYear() * 12 + now.getMonth()
  const previous = history.findLast((d) => {
    const key = monthLabelToSortKey(d.month)
    return key > 0 && key < currentKey && Number.isFinite(d.netWorth)
  })
  if (!previous) return null
  const change = netWorth - previous.netWorth
  return {
    change,
    pct: previous.netWorth !== 0 ? (change / Math.abs(previous.netWorth)) * 100 : null,
    since: previous.month,
  }
}
