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
