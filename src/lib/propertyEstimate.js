import { addMonths, fmtMonth } from './months.js'

// The Land Registry estimate: purchase price scaled by the change in the index since
// purchase. Always the index, never the custom growth rate. Null until the index
// covers the purchase month and at least one later month.
export function estimatePropertyValue(residence, hpiData) {
  const purchasePrice = Number(residence?.purchasePrice)
  const purchaseDate = residence?.purchaseDate
  if (!purchasePrice || !purchaseDate || !hpiData) return null

  const fromPurchase = hpiData.filter(d => d.month >= purchaseDate)
  if (fromPurchase.length < 2) return null

  const latest = fromPurchase[fromPurchase.length - 1]
  return {
    value: Math.round(purchasePrice * latest.index / fromPurchase[0].index),
    month: latest.month,
  }
}

// Sets the value that counts towards net wealth, and records where it came from.
// estimateMonth is the index month when the person accepted the Land Registry
// estimate, and is left out when they entered their own figure.
export function withPropertyValue(residence, value, estimateMonth) {
  if (estimateMonth) {
    return { ...residence, estimatedValue: value, valueSource: 'land-registry', valueMonth: estimateMonth }
  }
  if (value === residence.estimatedValue) return residence
  return { ...residence, estimatedValue: value, valueSource: 'own', valueMonth: null }
}

export function buildChartData(hpiData, purchasePrice, purchaseDate, growthRateOverride, applyOverrideToHistory) {
  if (!hpiData || hpiData.length < 6) return null

  const purchaseEntry = hpiData.find(d => d.month >= purchaseDate) ?? hpiData[0]
  const hpiBase = purchaseEntry.index

  const fromPurchase = hpiData.filter(d => d.month >= purchaseDate)
  if (fromPurchase.length < 2) return null

  // Compute growth rates first — needed for both history override and projection
  const last13  = hpiData.slice(-Math.min(13, hpiData.length))
  const nMonths = last13.length - 1
  const hpiAnnualGrowth = nMonths > 0
    ? Math.pow(last13[last13.length - 1].index / last13[0].index, 12 / nMonths) - 1
    : 0.03

  const annualGrowth  = growthRateOverride != null ? growthRateOverride / 100 : hpiAnnualGrowth
  const monthlyGrowth = Math.pow(1 + annualGrowth, 1 / 12) - 1

  const [purchaseYear, purchaseMonth] = purchaseDate.split('-').map(Number)

  const useOverrideHistory = growthRateOverride != null && applyOverrideToHistory

  const historical = fromPurchase.map(d => {
    let value
    if (useOverrideHistory) {
      const [dy, dm] = d.month.split('-').map(Number)
      const monthsElapsed = (dy - purchaseYear) * 12 + (dm - purchaseMonth)
      value = Math.round(purchasePrice * Math.pow(1 + monthlyGrowth, monthsElapsed))
    } else {
      value = Math.round(purchasePrice * d.index / hpiBase)
    }
    return { month: d.month, label: fmtMonth(d.month), value, projection: undefined, projLow: undefined, sdBand: undefined }
  })

  // SD band always uses HPI historical volatility regardless of override
  const last37 = hpiData.slice(-Math.min(37, hpiData.length))
  const returns = []
  for (let i = 1; i < last37.length; i++) {
    returns.push(last37[i].index / last37[i - 1].index - 1)
  }
  const mean     = returns.reduce((s, r) => s + r, 0) / (returns.length || 1)
  const variance = returns.reduce((s, r) => s + Math.pow(r - mean, 2), 0) / (returns.length || 1)
  const monthlySD = Math.sqrt(Math.max(variance, 0))

  const latestEntry = fromPurchase[fromPurchase.length - 1]
  const latestValue = useOverrideHistory
    ? historical[historical.length - 1].value
    : Math.round(purchasePrice * latestEntry.index / hpiBase)
  const latestMonth = latestEntry.month

  const projection = []
  for (let m = 1; m <= 12; m++) {
    const month   = addMonths(latestMonth, m)
    const projVal = Math.round(latestValue * Math.pow(1 + monthlyGrowth, m))
    const sdHalf  = Math.round(latestValue * monthlySD * Math.sqrt(m))
    projection.push({
      month,
      label:      fmtMonth(month),
      value:      undefined,
      projection: projVal,
      projLow:    Math.max(projVal - sdHalf, 0),
      sdBand:     sdHalf * 2,
    })
  }

  return {
    chartData: [...historical, ...projection],
    stats: {
      purchasePrice,
      currentValue:   latestValue,
      latestMonth,
      gain:           latestValue - purchasePrice,
      gainPct:        (latestValue - purchasePrice) / purchasePrice * 100,
      annualGrowth:   annualGrowth * 100,
      hpiAnnualGrowth: hpiAnnualGrowth * 100,
      usingOverride:  growthRateOverride != null,
    },
  }
}
