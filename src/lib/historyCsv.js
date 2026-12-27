// Reads a history CSV: a date column plus either a net worth column or category columns.
import { MONTHS } from './months.js'

const MONTHS_LONG = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

const label = (year, month) => (month >= 1 && month <= 12 ? `${MONTHS[month - 1]} ${year}` : null)

// Accepts 'Jan 2025', 'January 2025', 'Jan-25' (how Excel rewrites 'Jan 2025'), '2025-01',
// '2025-01-31', '31/01/2025' and '31 Jan 2025'. Anything else is null, never a guess.
export function parseMonthLabel(raw) {
  const s = raw.trim()

  const iso = s.match(/^(\d{4})-(\d{1,2})(?:-\d{1,2})?(?:[T ].*)?$/)
  if (iso) return label(iso[1], Number(iso[2]))

  const slash = s.match(/^(?:\d{1,2}\/)?(\d{1,2})\/(\d{4})$/)
  if (slash) return label(slash[2], Number(slash[1]))

  const named = s.match(/^(?:\d{1,2}[\s-]+)?([A-Za-z]{3,9})[\s-]+(\d{4}|\d{2})$/)
  if (named) {
    const name = named[1].toLowerCase()
    const index = MONTHS_LONG.findIndex((m) => m.startsWith(name) || (name === 'sept' && m === 'september'))
    return label(named[2].length === 2 ? `20${named[2]}` : named[2], index + 1)
  }

  return null
}

function parseValue(raw) {
  if (!raw) return null
  const cleaned = raw.replace(/[£$€\s]/g, '').replace(/,/g, '')
  const n = parseFloat(cleaned)
  return isNaN(n) ? null : Math.round(n)
}

const CAT_KEYWORDS = {
  cash:        ['cash', 'liquid', 'savings', 'bank', 'current'],
  pensions:    ['pension', 'sipp', 'retirement', 'drawdown'],
  investments: ['invest', 'isa', 'stocks', 'shares', 'portfolio'],
  property:    ['property', 'house', 'home', 'real_estate', 'equity'],
}
const DATE_KW  = ['date', 'month', 'period', 'time']
const VALUE_KW = ['net_worth', 'networth', 'worth', 'value', 'amount', 'balance', 'wealth']

function detectColumns(headers) {
  let dateCol  = -1
  let valueCol = -1
  const cats   = { cash: -1, pensions: -1, investments: -1, property: -1 }

  headers.forEach((h, i) => {
    const lower = h.toLowerCase().replace(/[\s\-]+/g, '_')
    if (dateCol === -1 && DATE_KW.some(k => lower.includes(k))) dateCol = i
    for (const [cat, kws] of Object.entries(CAT_KEYWORDS)) {
      if (cats[cat] === -1 && kws.some(k => lower.includes(k))) cats[cat] = i
    }
    if (valueCol === -1 && VALUE_KW.some(k => lower.replace(/[^a-z_]/g, '').includes(k))) valueCol = i
  })

  if (dateCol === -1) dateCol = 0
  const hasBreakdown = Object.values(cats).some(c => c !== -1)
  if (!hasBreakdown && (valueCol === -1 || valueCol === dateCol)) {
    valueCol = dateCol === 0 ? 1 : 0
  }

  return { dateCol, cats, valueCol, hasBreakdown }
}

function splitCsvLine(line) {
  const fields = []
  let cur = ''
  let inQuote = false
  for (const ch of line) {
    if (ch === '"') { inQuote = !inQuote; continue }
    if (ch === ',' && !inQuote) { fields.push(cur); cur = ''; continue }
    cur += ch
  }
  fields.push(cur)
  return fields.map(f => f.trim())
}

export function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter(l => l.trim())
  if (lines.length < 2) return { rows: [], ignored: [], headers: [], hasBreakdown: false }

  const headers = splitCsvLine(lines[0])
  const { dateCol, cats, valueCol, hasBreakdown } = detectColumns(headers)
  const used = new Set([dateCol, ...(hasBreakdown ? Object.values(cats) : [valueCol])])
  const ignored = headers.filter((h, i) => h && !used.has(i))

  const rows = []
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i])
    const rawDate = cells[dateCol] ?? ''
    const month   = parseMonthLabel(rawDate)

    let row = { rawDate, month }
    let error = !month ? `Cannot parse date "${rawDate}"` : null
    // An unquoted £30,400 splits into two cells and shifts every value after it
    if (!error && cells.slice(headers.length).some(Boolean)) {
      error = `More values than columns for ${month}. Remove the thousands commas or put each amount in quotes.`
    }

    if (hasBreakdown) {
      let total = 0
      for (const [cat, col] of Object.entries(cats)) {
        const val = col !== -1 ? parseValue(cells[col] ?? '') : 0
        row[cat] = val ?? 0
        total += row[cat]
      }
      row.netWorth = total
      if (!error && total === 0) error = 'All category values are zero or missing'
    } else {
      const rawValue = cells[valueCol] ?? ''
      row.rawValue  = rawValue
      row.netWorth  = parseValue(rawValue)
      if (!error && row.netWorth === null) error = `Cannot parse value "${rawValue}"`
    }

    row.error = error
    if (!month && !row.netWorth) continue
    rows.push(row)
  }

  return { rows, ignored, headers, hasBreakdown }
}
