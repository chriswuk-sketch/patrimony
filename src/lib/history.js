import fs from 'fs'
import path from 'path'

const historyPath = path.join(process.cwd(), 'data', 'history.json')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function monthLabelToSortKey(label) {
  const parts = String(label).split(' ')
  const mi = MONTHS.indexOf(parts[0])
  const year = parseInt(parts[1], 10)
  return isNaN(year) || mi === -1 ? 0 : year * 12 + mi
}

// Accepts { history: [{ month }] } and the bare [{ date }] array used by
// data/history.example.json. A missing file is an empty history; an unreadable
// one throws, so that callers never overwrite it.
export function readHistory() {
  let raw
  try {
    raw = fs.readFileSync(historyPath, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  const data = JSON.parse(raw)
  const entries = Array.isArray(data) ? data : data.history ?? []
  return entries.map(({ date, ...entry }) => ({ ...entry, month: entry.month ?? date }))
}

// One entry per month: an incoming entry replaces the existing one for its month.
export function mergeHistory(existing, incoming) {
  const byMonth = new Map()
  for (const entry of [...existing, ...incoming]) byMonth.set(entry.month, entry)
  return [...byMonth.values()]
}

export function writeHistory(entries) {
  const history = [...entries].sort(
    (a, b) => monthLabelToSortKey(a.month) - monthLabelToSortKey(b.month)
  )
  const updated = { history }
  fs.writeFileSync(historyPath, JSON.stringify(updated, null, 2))
  return updated
}

// Net wealth on a given date, in the same shape as an imported CSV row.
// Property is net of the mortgage, so the four categories add up to netWorth.
export function buildSnapshot(wealth, now) {
  const sum = (items) => items.reduce((s, item) => s + (Number(item.value) || 0), 0)
  const cash = sum(wealth.cash.accounts)
  const pensions = sum(wealth.pension.holdings)
  const investments = sum(wealth.isa.holdings)
  const property =
    (Number(wealth.property.primaryResidence.estimatedValue) || 0) -
    (Number(wealth.liabilities.mortgage.balance) || 0)

  const pad = (n) => String(n).padStart(2, '0')
  return {
    month: `${MONTHS[now.getMonth()]} ${now.getFullYear()}`,
    recordedOn: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    netWorth: cash + pensions + investments + property,
    cash,
    pensions,
    investments,
    property,
  }
}
