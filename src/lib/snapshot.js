import { fmtMonth } from './months.js'
import { summariseWealth } from './netWorth.js'
import { hasOwnership } from './ownership.js'

// Net wealth in a 'YYYY-MM' month, in the same shape as an imported CSV row. Property is
// your share after the mortgage, so the four categories add up to netWorth. `detail` holds
// what is needed later to explain a change: it can't be reconstructed afterwards.
export function buildSnapshot(wealth, month) {
  const s = summariseWealth(wealth)
  const holdings = {}
  for (const [kind, items] of [['isa', wealth.isa.holdings], ['pension', wealth.pension.holdings]]) {
    for (const h of items) {
      holdings[h.id] = { kind, value: Number(h.value) || 0, units: Number(h.units) > 0 ? Number(h.units) : null }
    }
  }
  return {
    month: fmtMonth(month),
    netWorth: s.netWorth,
    cash: s.cash,
    pensions: s.pension,
    investments: s.isa,
    property: s.propertyEquity,
    // Left out until ownership is set up, so that the app can ask about these months then
    ...(hasOwnership(wealth.property.primaryResidence) && { share: s.share }),
    detail: { homeValue: s.homeValue, mortgage: s.mortgage, holdings },
  }
}
