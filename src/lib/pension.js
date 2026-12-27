// What the sliders show until the person sets them
export const PENSION_DEFAULTS = { currentAge: 35, retireAge: 60, growthRate: 6, monthlyContrib: 500, contribGrowthRate: 3 }

// A year's contributions, `years` years from now. They rise once a year.
export const yearlyContribution = (monthly, risePct, years) => 12 * monthly * Math.pow(1 + risePct / 100, years)

// One year of growth. Contributions are paid in monthly, so on average they earn half a
// year of growth in the year they are paid.
export function growOneYear(pot, growthPct, contributions) {
  const growth = 1 + growthPct / 100
  return pot * growth + contributions * Math.sqrt(growth)
}

// Pot at each age from now to retirement, in nominal terms and in today's money.
export function projectPension({ currentPot, currentAge, retireAge, growthRate, monthlyContrib, contribGrowthRate, inflation = 2 }) {
  const data = []
  let pot = currentPot
  for (let age = currentAge; age <= retireAge; age++) {
    const years = age - currentAge
    data.push({
      age,
      value: Math.round(pot),
      realValue: Math.round(pot / Math.pow(1 + inflation / 100, years)),
    })
    pot = growOneYear(pot, growthRate, yearlyContribution(monthlyContrib, contribGrowthRate, years))
  }
  return data
}

// The saved age plus the full years since it was set. Null if none was saved.
export function ageNow(projection, now) {
  if (!projection?.currentAge) return null
  const set = projection.ageSetOn?.split('-').map(Number)
  if (!set) return projection.currentAge
  const passed = now.getMonth() + 1 > set[1] || (now.getMonth() + 1 === set[1] && now.getDate() >= set[2])
  return projection.currentAge + Math.max(now.getFullYear() - set[0] - (passed ? 0 : 1), 0)
}
