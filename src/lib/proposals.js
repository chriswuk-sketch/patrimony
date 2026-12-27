import { mortgageSchedule } from './mortgage.js'

const LARGE_CHANGE = 0.25

const toPence = (n) => Math.round(n * 100) / 100

// A proposal is { status: 'calculated' | 'kept', value, last, reason?, ... }.
// 'kept' means the last saved value stands, and reason says why.
const kept = (last, reason) => ({ status: 'kept', value: last, last, reason })

export function proposeHolding(holding, quote) {
  const last = holding.value
  const units = Number(holding.units)
  if (!holding.symbol) return kept(last, 'no-symbol')
  if (!(units > 0)) return kept(last, 'no-units')
  if (!quote || quote.fallback || !(quote.price > 0)) return kept(last, 'no-price')
  if (quote.currency !== 'GBP') return { ...kept(last, 'not-gbp'), currency: quote.currency }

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

export function proposeMortgage(residence, asOfMonth) {
  const last = residence?.mortgageBalance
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
  return [...new Set(holdings.filter((h) => h.symbol && Number(h.units) > 0).map((h) => h.symbol))]
}

export function buildProposals(wealth, quotes, asOfMonth) {
  const forHoldings = (holdings = []) =>
    Object.fromEntries(holdings.map((h) => [h.id, proposeHolding(h, quotes[h.symbol])]))
  return {
    isa: forHoldings(wealth.isa?.holdings),
    pension: forHoldings(wealth.pension?.holdings),
    mortgage: proposeMortgage(wealth.property?.primaryResidence, asOfMonth),
  }
}
