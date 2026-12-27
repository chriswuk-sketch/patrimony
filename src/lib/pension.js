const INFLATION = 0.02

// Pot at each age from now to retirement, in nominal terms and in today's money.
// Contributions rise once a year. They are paid in monthly, so on average each year's
// contributions earn half a year of growth in the year they are paid.
export function projectPension({ currentPot, currentAge, retireAge, growthRate, monthlyContrib, contribGrowthRate }) {
  const growth = 1 + growthRate / 100
  const data = []
  let pot = currentPot
  for (let age = currentAge; age <= retireAge; age++) {
    const years = age - currentAge
    data.push({
      age,
      value: Math.round(pot),
      realValue: Math.round(pot / Math.pow(1 + INFLATION, years)),
    })
    const contributions = 12 * monthlyContrib * Math.pow(1 + contribGrowthRate / 100, years)
    pot = pot * growth + contributions * Math.sqrt(growth)
  }
  return data
}
