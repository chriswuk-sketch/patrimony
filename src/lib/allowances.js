// ISA and pension allowances by UK tax year (6 April to 5 April).
//
// Each spring, check these pages and add the new year:
//   https://www.gov.uk/individual-savings-accounts/how-isas-work
//   https://www.gov.uk/government/publications/rates-and-allowances-pension-schemes/pension-schemes-rates
// 2027-28 follows the Autumn Budget of 28 October 2026, which left both limits unchanged
// and dropped the planned £12,000 cash ISA limit for under-65s.
export const ALLOWANCES = {
  '2023-24': { isa: 20000, pension: 60000 },
  '2024-25': { isa: 20000, pension: 60000 },
  '2025-26': { isa: 20000, pension: 60000 },
  '2026-27': { isa: 20000, pension: 60000 },
  '2027-28': { isa: 20000, pension: 60000 },
}

// Providers that use "relief at source" claim basic-rate relief and add it to the pension:
// £80 paid becomes £100. The whole £100 counts towards the allowance.
const BASIC_RATE = 0.2
const CARRY_FORWARD_YEARS = 3
const FIELDS = ['isa', 'pensionNet', 'pensionGross', 'pensionAllowance']

const startYear = (taxYear) => Number(taxYear.slice(0, 4))
const taxYearFrom = (start) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`

// date is 'YYYY-MM-DD' in local time.
export function taxYearOf(date) {
  const year = Number(date.slice(0, 4))
  return taxYearFrom(date.slice(5) >= '04-06' ? year : year - 1)
}

export const shiftTaxYear = (taxYear, n) => taxYearFrom(startYear(taxYear) + n)
export const taxYearStart = (taxYear) => `${startYear(taxYear)}-04-06`
export const taxYearEnd = (taxYear) => `${startYear(taxYear) + 1}-04-05`

// Whole days after the given date until the tax year ends: 0 on 5 April itself.
export const daysLeft = (date) => Math.round((Date.parse(taxYearEnd(taxYearOf(date))) - Date.parse(date)) / 86400000)

// The tax year and the earlier ones that unused pension allowance can come from, newest first.
export const editableYears = (taxYear) =>
  Array.from({ length: CARRY_FORWARD_YEARS + 1 }, (_, i) => shiftTaxYear(taxYear, -i)).filter((y) => ALLOWANCES[y])

// A year that isn't in the table yet uses the latest one, and confirmed is false.
export function limitsFor(taxYear) {
  const known = ALLOWANCES[taxYear]
  return { ...(known ?? ALLOWANCES[Object.keys(ALLOWANCES).sort().at(-1)]), confirmed: Boolean(known) }
}

const against = (limit, used) => ({ limit, used, left: Math.max(limit - used, 0), over: Math.max(used - limit, 0) })

// Null when nothing has been entered, which is not the same as nothing paid in.
export function isaUse(record, taxYear) {
  return record?.isa == null ? null : against(limitsFor(taxYear).isa, record.isa)
}

export function pensionUse(record, taxYear) {
  if (record?.pensionNet == null && record?.pensionGross == null) return null
  const paid = record.pensionNet ?? 0
  const relief = Math.round((paid / (1 - BASIC_RATE) - paid) * 100) / 100
  const gross = record.pensionGross ?? 0
  return {
    ...against(record.pensionAllowance ?? limitsFor(taxYear).pension, paid + relief + gross),
    paid, relief, gross,
  }
}

// Unused pension allowance from the three tax years before taxYear. A year that went over its
// own allowance has already used up some of the years before it, earliest first. Years
// without figures count as nothing and are listed in missing.
export function carryForward(records, taxYear) {
  const unused = {}
  const earlier = Object.keys(records ?? {}).filter((y) => y < taxYear).sort()
  const window = (y) => Array.from({ length: CARRY_FORWARD_YEARS }, (_, i) => shiftTaxYear(y, i - CARRY_FORWARD_YEARS))
  for (const year of earlier) {
    const use = pensionUse(records[year], year)
    if (!use) continue
    unused[year] = use.left
    let excess = use.over
    for (const y of window(year)) {
      const taken = Math.min(excess, unused[y] ?? 0)
      if (taken > 0) unused[y] -= taken
      excess -= taken
    }
  }
  const years = window(taxYear)
  return {
    total: years.reduce((sum, y) => sum + (unused[y] ?? 0), 0),
    missing: years.filter((y) => unused[y] == null),
  }
}

// Merges { taxYear: { field: amount } } into the saved records. A null clears a field, and
// anything that isn't an amount is ignored.
export function mergeAllowances(existing = {}, incoming = {}, today) {
  const merged = { ...existing }
  for (const [year, fields] of Object.entries(incoming)) {
    if (!/^\d{4}-\d{2}$/.test(year) || !fields) continue
    const record = { ...existing[year] }
    let changed = false
    for (const field of FIELDS) {
      const value = fields[field]
      if (value === null) delete record[field]
      else if (Number.isFinite(value) && value >= 0) record[field] = value
      else continue
      changed = true
    }
    if (changed) merged[year] = { ...record, updatedOn: today }
  }
  return merged
}
