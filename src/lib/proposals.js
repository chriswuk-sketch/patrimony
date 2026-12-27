import { mortgageSchedule } from './mortgage.js'
import { outstandingMortgage } from './netWorth.js'

const LARGE_CHANGE = 0.25

const toPence = (n) => Math.round(n * 100) / 100

// A proposal is { status: 'calculated' | 'kept', value, last, reason?, ... }.
// 'kept' means the last saved value stands, and reason says why.
const kept = (last, reason) => ({ status: 'kept', value: last, last, reason })

// savedUnits is the number of units at the last update, if they have changed since.
export function proposeHolding(holding, quote, savedUnits) {
  const last = holding.value
  const units = Number(holding.units)
  if (!holding.symbol) return kept(last, 'no-symbol')
  if (!(units > 0)) return kept(last, 'no-units')
  // Without a price, units bought or sold are valued at the last known one
  const fallback = (reason) => ({
    ...kept(last, reason),
    value: savedUnits > 0 && savedUnits !== units ? toPence(last * units / savedUnits) : last,
  })
  if (!quote || quote.fallback || !(quote.price > 0)) return fallback('no-price')
  if (quote.currency !== 'GBP') return { ...fallback('not-gbp'), currency: quote.currency }

  const value = toPence(units * quote.price)
  return {
    status: 'calculated',
    value,
    last,
    units,
    price: quote.price,
    priceDate: quote.timestamp,
    largeChange: last > 0 && Math.abs(value - last) / last > LARGE_CHANGE,
  }
}

// last is the balance that counts now, which may itself come from the schedule.
export function proposeMortgage(residence, asOfMonth, last = residence?.mortgageBalance) {
  const schedule = mortgageSchedule(residence, asOfMonth)
  if (!schedule) return kept(last, 'no-schedule')

  const value = toPence(schedule.outstandingBalance)
  // A repayment balance never rises, so a lower saved balance means the schedule is
  // missing something, usually an overpayment.
  if (last > 0 && value > last) return { ...kept(last, 'below-schedule'), scheduled: value }
  return {
    status: 'calculated',
    value,
    last,
    paymentsMade: schedule.paymentsMade,
    monthlyPayment: schedule.monthlyPayment,
  }
}

export function symbolsToPrice(wealth) {
  const holdings = [...(wealth?.isa?.holdings ?? []), ...(wealth?.pension?.holdings ?? [])]
  return [...new Set(holdings.filter((h) => h.symbol).map((h) => h.symbol))]
}

// unitValues are the units typed in the monthly update, by holding id.
export function buildProposals(wealth, quotes, asOfMonth, unitValues = {}) {
  const forHoldings = (holdings = []) =>
    Object.fromEntries(holdings.map((h) => [
      h.id,
      proposeHolding({ ...h, units: unitValues[h.id] ?? h.units }, quotes[h.symbol], Number(h.units)),
    ]))
  return {
    isa: forHoldings(wealth.isa?.holdings),
    pension: forHoldings(wealth.pension?.holdings),
    mortgage: proposeMortgage(wealth.property?.primaryResidence, asOfMonth, outstandingMortgage(wealth).balance),
  }
}
