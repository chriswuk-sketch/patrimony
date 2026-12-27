import { MONTHS, monthLabelToSortKey } from './months.js'
import { hasOwnership, ownershipShare, scheduledShare } from './ownership.js'

const labelToMonth = (label) => {
  const [name, year] = label.split(' ')
  return `${year}-${String(MONTHS.indexOf(name) + 1).padStart(2, '0')}`
}

// Entries that may still count the whole home: saved or imported without a share.
export function entriesWithoutShare(history, residence) {
  return hasOwnership(residence) ? history.filter((d) => d.share == null) : []
}

// Settles those entries. 'apply' scales the property figure by your share in that month;
// 'keep' takes the figures as your share already. An entry with only a total can't be
// scaled, so its figure stays as it is.
export function settleShares(history, residence, choice) {
  return history.map((d) => {
    if (d.share != null || monthLabelToSortKey(d.month) === 0) return d
    const share = d.detail
      ? ownershipShare(residence, d.detail.mortgage)
      : scheduledShare(residence, labelToMonth(d.month))
    if (choice !== 'apply' || !Number.isFinite(d.property)) return { ...d, share }
    const property = d.property * share
    return { ...d, share, property, netWorth: d.netWorth - d.property + property }
  })
}
