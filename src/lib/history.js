import fs from 'fs'
import path from 'path'
import { monthLabelToSortKey } from './months.js'

const historyPath = path.join(process.cwd(), 'data', 'history.json')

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

// Copies the history beside itself before a change that can't be undone in the app.
export function backUpHistory(now) {
  const stamp = now.toISOString().replace(/[:.]/g, '-')
  fs.copyFileSync(historyPath, path.join(path.dirname(historyPath), `history.backup-${stamp}.json`))
}

// 'YYYY-MM-DD' in local time: toISOString gives yesterday just after midnight in summer.
export function localDate(d) {
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
