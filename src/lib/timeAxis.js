import { MONTHS } from './months.js'

const STEPS = [1, 2, 3, 6, 12, 24, 60, 120]

// Month sort keys (year × 12 + month) to label, evenly spaced in time, at most maxTicks.
export function monthTicks(first, last, maxTicks = 8) {
  const step = STEPS.find((s) => (last - first) / s + 1 <= maxTicks) ?? STEPS[STEPS.length - 1]
  const ticks = []
  for (let key = Math.ceil(first / step) * step; key <= last; key += step) ticks.push(key)
  return ticks
}

export const keyToLabel = (key) => `${MONTHS[key % 12]} ${Math.floor(key / 12)}`
