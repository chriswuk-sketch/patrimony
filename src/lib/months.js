export const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export function fmtMonth(yyyymm) {
  const [y, m] = yyyymm.split('-')
  return `${MONTHS[parseInt(m, 10) - 1]} ${y}`
}

export function addMonths(yyyymm, n) {
  const [y, m] = yyyymm.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Today as 'YYYY-MM-DD' in local time
export function localToday() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export const todayMonth = () => localToday().slice(0, 7)

// Sort key of a history label such as 'Jan 2025', or 0 if it isn't one.
export function monthLabelToSortKey(label) {
  const [name, year] = String(label).split(' ')
  const month = MONTHS.indexOf(name)
  return month === -1 || !/^\d{4}$/.test(year) ? 0 : Number(year) * 12 + month
}

// 'YYYY-MM' of a sort key.
export const sortKeyToMonth = (key) => `${Math.floor(key / 12)}-${String((key % 12) + 1).padStart(2, '0')}`
