// Explains the change in net wealth between two history entries.

export const CATEGORIES = [
  ['cash', 'Cash'],
  ['investments', 'ISA'],
  ['pensions', 'Pensions'],
  ['property', 'Home equity'],
]

// The change in a product a × b, split between its two factors. Each factor's change is
// valued at the average level of the other, so the parts add up exactly and neither
// period is favoured as the base.
const splitProduct = (a0, a1, b0, b1) => ({
  fromA: (a1 - a0) * (b0 + b1) / 2,
  fromB: (b1 - b0) * (a0 + a1) / 2,
})

export function changeByCategory(previous, current) {
  if (CATEGORIES.every(([key]) => previous[key] == null)) return null
  return CATEGORIES.map(([key, label]) => ({
    key,
    label,
    amount: (Number(current[key]) || 0) - (Number(previous[key]) || 0),
  }))
}

// In inflation-adjusted terms the earlier net wealth is worth more in later prices, so the
// change is smaller by that difference. It gets its own row next to the nominal causes.
export function withInflation(causes, previousNominal, previousReal) {
  const amount = previousNominal - previousReal
  return causes && [...causes, { key: 'inflation', label: 'Lost to inflation', amount }]
}

// Null when the earlier entry was imported or saved before details were recorded.
export function changeByCause(previous, current) {
  if (!previous.detail || !current.detail) return null

  let paidIn = 0
  let market = 0
  let unsplit = 0
  const before = previous.detail.holdings
  const after = current.detail.holdings
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const p = before[id]
    const c = after[id]
    // A holding that was added or removed is money in or out. A fund switch nets out.
    if (!p) paidIn += c.value
    else if (!c) paidIn -= p.value
    else if (p.units && c.units) {
      const { fromA, fromB } = splitProduct(p.units, c.units, p.value / p.units, c.value / c.units)
      paidIn += fromA
      market += fromB
    } else unsplit += c.value - p.value
  }

  // Capital repaid is all yours (see ownership.js), so it counts in full. A change in the
  // home's value counts at your average share. The rest is your share of the gains or
  // losses made so far, which grows as you repay.
  const s0 = previous.share ?? 1
  const s1 = current.share ?? 1
  const homePrice = (s0 + s1) / 2 * (current.detail.homeValue - previous.detail.homeValue)
  const repaid = previous.detail.mortgage - current.detail.mortgage
  const share = current.property - previous.property - homePrice - repaid

  return [
    { key: 'cash', label: 'Cash saved or spent', amount: current.cash - previous.cash },
    { key: 'paidIn', label: 'Paid into ISA and pensions', amount: paidIn },
    { key: 'market', label: 'Market movement', amount: market },
    { key: 'homePrice', label: 'Home value', amount: homePrice },
    { key: 'mortgage', label: 'Mortgage repaid', amount: repaid },
    { key: 'share', label: 'Change in your share of the home', amount: share },
    { key: 'unsplit', label: 'ISA and pensions without units', amount: unsplit },
  ].filter((c) => Math.abs(c.amount) >= 0.5)
}
