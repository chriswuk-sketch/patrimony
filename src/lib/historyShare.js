import { MONTHS, monthLabelToSortKey } from './months.js'
import { mortgageSchedule } from './mortgage.js'
import { summariseWealth, wealthMonth } from './netWorth.js'
import { hasOwnership, ownershipShare } from './ownership.js'

// How far a figure may be from what is expected and still count as a match
const TOLERANCE = 0.25
// The purchase date may be entered a little late, so look slightly before it too
const MONTHS_BEFORE_PURCHASE = 3

const labelToMonth = (label) => {
  const [name, year] = label.split(' ')
  return `${year}-${String(MONTHS.indexOf(name) + 1).padStart(2, '0')}`
}

const monthKey = (month) => {
  const [y, m] = month.split('-').map(Number)
  return y * 12 + m - 1
}

// What the whole home was worth and what was owed in a past month. The value is taken on a
// straight line from the purchase price to today's value.
function homeInMonth(wealth, label) {
  const residence = wealth.property.primaryResidence
  const month = labelToMonth(label)
  const { homeValue } = summariseWealth(wealth)
  const start = monthKey(residence.purchaseDate)
  const end = monthKey(wealthMonth(wealth))
  const passed = end > start ? Math.min(Math.max((monthKey(month) - start) / (end - start), 0), 1) : 0
  const loan = residence.purchasePrice - residence.deposit
  return {
    value: residence.purchasePrice + (homeValue - residence.purchasePrice) * passed,
    balance: mortgageSchedule(residence, month)?.outstandingBalance ?? loan,
  }
}

const scaled = (entry, property, share) => ({
  ...entry, share, property, netWorth: entry.netWorth - entry.property + property,
})

// Whether an entry's property figure is the whole home's equity, your share of it, or the
// home's full value. Null when it isn't clearly one of them.
function basisOf(entry, share, home) {
  const equity = home.value - home.balance
  const options = [['whole', equity], ['mine', share * equity]]
  // The app itself once saved the full value while no mortgage balance was entered
  if (entry.recordedOn) options.push(['value', home.value])
  const matches = options
    .map(([basis, expected]) => ({ basis, distance: Math.abs(entry.property / expected - 1) }))
    .filter((o) => o.distance <= TOLERANCE)
    .sort((a, b) => a.distance - b.distance)
  const imported = !entry.recordedOn
  return matches.length === 0 || (imported && matches.length > 1) ? null : matches[0].basis
}

function needsShare(entry, residence) {
  const key = monthLabelToSortKey(entry.month)
  return entry.share == null && Boolean(Number(entry.property)) && key > 0 && Boolean(residence.purchaseDate) &&
    key >= monthKey(residence.purchaseDate) - MONTHS_BEFORE_PURCHASE
}

// Puts earlier months on the same basis as new ones: only your share of the home. It works
// on a copy, so the saved history keeps its original figures and a corrected deposit or
// date is picked up next time. An entry that matches neither basis stays without a share.
export function withShares(history, wealth) {
  const residence = wealth.property.primaryResidence
  if (!hasOwnership(residence)) return history
  return history.map((entry) => {
    if (!needsShare(entry, residence)) return entry
    const home = homeInMonth(wealth, entry.month)
    if (entry.detail) {
      const balance = entry.detail.mortgage > 0 ? entry.detail.mortgage : home.balance
      const share = ownershipShare(residence, balance)
      const detail = { ...entry.detail, mortgage: balance }
      return { ...scaled(entry, share * (entry.detail.homeValue - balance), share), detail }
    }
    const share = ownershipShare(residence, home.balance)
    switch (basisOf(entry, share, home)) {
      case 'whole': return scaled(entry, share * entry.property, share)
      case 'value': return scaled(entry, share * (entry.property - home.balance), share)
      case 'mine': return { ...entry, share }
      default: return entry
    }
  })
}

// Months since the purchase whose basis could not be worked out.
export function entriesWithoutShare(history, residence) {
  return hasOwnership(residence)
    ? history.filter((d) => needsShare(d, residence) && monthLabelToSortKey(d.month) >= monthKey(residence.purchaseDate))
    : []
}

// Records the person's answer for those months: 'apply' scales the property figure by your
// share, 'keep' takes it as your share already.
export function settleShares(history, wealth, choice) {
  const residence = wealth.property.primaryResidence
  const open = new Set(entriesWithoutShare(withShares(history, wealth), residence).map((d) => d.month))
  return history.map((entry) => {
    if (!open.has(entry.month)) return entry
    const share = ownershipShare(residence, homeInMonth(wealth, entry.month).balance)
    return choice === 'apply' ? scaled(entry, entry.property * share, share) : { ...entry, share }
  })
}
