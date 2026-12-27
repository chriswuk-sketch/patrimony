import { addMonths } from './months.js'
import { balanceWithPayment, monthlyRepayment, mortgageSchedule } from './mortgage.js'
import { summariseWealth, wealthMonth } from './netWorth.js'
import { ownershipShare } from './ownership.js'
import { PENSION_DEFAULTS, ageNow, growOneYear, yearlyContribution } from './pension.js'

export const SCENARIOS = ['low', 'central', 'high']
export const RATES = ['inflation', 'cash', 'isa', 'pension', 'property']
export const MAX_YEARS = 40

// Percentages a year. Cash and property are judgements, not forecasts: in the central
// scenario the home keeps pace with prices. Pension growth in the central scenario is the
// Pension tab's rate, and the ISA starts from the same one.
const CENTRAL = { inflation: 2, cash: 3, property: 2 }
const SPREAD = { inflation: 0, cash: 1, isa: 3, pension: 3, property: 2 }

const numberOr = (value, fallback) => (Number.isFinite(value) ? value : fallback)

// Everything the projection assumes. Only what the person changed is saved, in
// `wealth.projection`. The other low and high rates keep their distance from the central
// ones, so they move with them. Pension contributions, their yearly rise and central
// pension growth live in `wealth.pension.projection`, shared with the Pension tab.
export function projectionSettings(wealth, now) {
  const saved = wealth.projection ?? {}
  const pension = wealth.pension.projection ?? {}
  const pensionGrowth = numberOr(pension.growthRate, PENSION_DEFAULTS.growthRate)

  const edited = saved.scenarios ?? {}
  const central = {}
  for (const rate of RATES) {
    const usual = rate === 'isa' || rate === 'pension' ? pensionGrowth : CENTRAL[rate]
    central[rate] = rate === 'pension' ? usual : numberOr(edited.central?.[rate], usual)
  }
  const around = (name, sign) => Object.fromEntries(RATES.map((rate) => [
    rate, numberOr(edited[name]?.[rate], central[rate] + sign * SPREAD[rate]),
  ]))

  // Without a saved age there is no retirement date to stop at
  const age = ageNow(pension, now)
  const retireAge = numberOr(pension.retireAge, PENSION_DEFAULTS.retireAge)
  const maxYears = age ? Math.min(Math.max(retireAge - age, 1), MAX_YEARS) : MAX_YEARS
  return {
    scenarios: { low: around('low', -1), central, high: around('high', 1) },
    monthlyCash: numberOr(saved.monthlyCash, 0),
    monthlyIsa: numberOr(saved.monthlyIsa, 0),
    monthlyPension: numberOr(pension.monthlyContrib, PENSION_DEFAULTS.monthlyContrib),
    contributionRise: numberOr(pension.contribGrowthRate, PENSION_DEFAULTS.contribGrowthRate),
    retireAge: age ? retireAge : null,
    maxYears,
    years: Math.min(numberOr(saved.years, age ? maxYears : 25), maxYears),
  }
}

// How the mortgage is paid from now on: at the rate in the Property settings, with the
// scheduled payment, or a higher one if the balance would otherwise outlast the term.
// Null if nothing is owed; without mortgage details the balance can only stay as it is.
export function mortgagePlan(wealth) {
  const { mortgage: balance } = summariseWealth(wealth)
  if (!balance) return null
  const residence = wealth.property.primaryResidence
  const schedule = mortgageSchedule(residence, wealthMonth(wealth))
  const rate = Number(residence.interestRate)
  const monthsLeft = schedule ? Number(residence.mortgageTerm) * 12 - schedule.paymentsMade : 0
  if (monthsLeft <= 0) return { balance, known: false, after: () => balance }

  const payment = Math.max(schedule.monthlyPayment, monthlyRepayment(balance, rate, monthsLeft / 12))
  const after = (months) => {
    const left = balanceWithPayment(balance, rate, payment, Math.min(months, monthsLeft))
    return left < 0.01 ? 0 : left
  }
  let paidOffAfter = 1
  while (after(paidOffAfter) > 0) paidOffAfter++
  return { balance, known: true, rate, payment, paidOffAfter, after }
}

// One point a year from the last monthly update, in the money of the day. `paidIn` is the
// total added since then; for the home it is the mortgage capital repaid, all of which
// counts as yours (see ownership.js). `deflator` turns an amount into today's money.
// `realPaidIn` deflates each payment from when it was made.
export function projectWealth(wealth, settings, scenario) {
  const rates = settings.scenarios[scenario]
  const residence = wealth.property.primaryResidence
  const start = summariseWealth(wealth)
  const base = wealthMonth(wealth)
  const plan = mortgagePlan(wealth)
  const monthly = { cash: settings.monthlyCash, isa: settings.monthlyIsa, pension: settings.monthlyPension }

  const pots = { cash: start.cash, isa: start.isa, pension: start.pension }
  const paidIn = { cash: 0, isa: 0, pension: 0, property: 0 }
  const realPaidIn = { ...paidIn }
  let mortgage = start.mortgage
  const points = []
  for (let year = 0; ; year++) {
    const homeValue = start.homeValue * Math.pow(1 + rates.property / 100, year)
    const share = ownershipShare(residence, mortgage)
    const property = share * (homeValue - mortgage)
    points.push({
      year,
      month: addMonths(base, year * 12),
      ...pots,
      property,
      netWorth: pots.cash + pots.isa + pots.pension + property,
      homeValue,
      mortgage,
      share,
      paidIn: { ...paidIn },
      realPaidIn: { ...realPaidIn },
      deflator: Math.pow(1 + rates.inflation / 100, -year),
    })
    if (year === settings.years) return points

    const midYear = Math.pow(1 + rates.inflation / 100, -(year + 0.5))
    const pay = (kind, amount) => {
      paidIn[kind] += amount
      realPaidIn[kind] += amount * midYear
    }
    for (const kind of ['cash', 'isa', 'pension']) {
      const amount = yearlyContribution(monthly[kind], settings.contributionRise, year)
      pots[kind] = growOneYear(pots[kind], rates[kind], amount)
      pay(kind, amount)
    }
    const nextMortgage = plan ? plan.after((year + 1) * 12) : 0
    pay('property', mortgage - nextMortgage)
    mortgage = nextMortgage
  }
}

const KINDS = ['cash', 'isa', 'pension', 'property']

// Where the final figure comes from: today's value, money paid in, and the rest, which is
// growth. For the home that rest is the change in price and in your share.
export function explainProjection(points, real) {
  const first = points[0]
  const last = points[points.length - 1]
  const factor = real ? last.deflator : 1
  const paid = real ? last.realPaidIn : last.paidIn
  const rows = KINDS.map((kind) => {
    const end = last[kind] * factor
    return { kind, today: first[kind], paidIn: paid[kind], growth: end - first[kind] - paid[kind], end }
  })
  const sum = (key) => rows.reduce((s, row) => s + row[key], 0)
  return { rows, total: { today: sum('today'), paidIn: sum('paidIn'), growth: sum('growth'), end: sum('end') } }
}
