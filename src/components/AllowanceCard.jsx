'use client'

import { useState } from 'react'
import AllowanceModal from './AllowanceModal'
import {
  carryForward, daysLeft, isaUse, limitsFor, pensionUse, shiftTaxYear, taxYearEnd, taxYearOf, taxYearStart,
} from '@/lib/allowances'
import { localToday } from '@/lib/months'

const fmt = (n) => '£' + Math.round(n).toLocaleString('en-GB')
const fmtDate = (date) =>
  new Date(`${date}T12:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })

// covered is unused allowance from earlier years, which can absorb going over this year's
function Allowance({ title, limit, use, covered = 0, children }) {
  const uncovered = Math.max((use?.over ?? 0) - covered, 0)
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4 mb-2">
        <p className="text-text-primary text-sm font-medium">{title}</p>
        <p className="text-sm tabular-nums">
          {!use ? (
            <span className="text-text-muted">Nothing entered yet</span>
          ) : uncovered > 0 ? (
            <span className="text-red-400 font-semibold">⚠ {fmt(uncovered)} over</span>
          ) : use.over > 0 ? (
            <span className="text-gold font-semibold">{fmt(use.over)} from earlier years</span>
          ) : (
            <span className="text-gold font-semibold">{fmt(use.left)} left</span>
          )}
        </p>
      </div>
      <div
        role="meter"
        aria-label={`${title} allowance used`}
        aria-valuemin={0}
        aria-valuemax={limit}
        aria-valuenow={Math.min(use?.used ?? 0, limit)}
        aria-valuetext={use ? `${fmt(use.used)} of ${fmt(limit)}` : 'Nothing entered yet'}
        className="h-2 rounded bg-gold/15 overflow-hidden"
      >
        <div
          className={`h-full rounded ${uncovered > 0 ? 'bg-red-400' : 'bg-gold'}`}
          style={{ width: `${limit > 0 ? Math.min((use?.used ?? 0) / limit, 1) * 100 : 0}%` }}
        />
      </div>
      <div className="text-text-muted text-xs mt-2 space-y-1">
        <p>{use ? `${fmt(use.used)} used of ${fmt(limit)}` : `The allowance is ${fmt(limit)}`}</p>
        {children}
      </div>
    </div>
  )
}

const pensionParts = ({ paid, relief, gross }) =>
  [
    paid > 0 && `${fmt(paid)} from your bank account`,
    relief > 0 && `${fmt(relief)} tax relief`,
    gross > 0 && `${fmt(gross)} through your employer`,
  ].filter(Boolean).join(' + ')

// How much of this tax year's ISA and pension allowances is used, and what is left.
export default function AllowanceCard({ records, onSaved }) {
  const [editingYear, setEditingYear] = useState(null)

  const today = localToday()
  const taxYear = taxYearOf(today)
  const lastYear = shiftTaxYear(taxYear, -1)
  const record = records?.[taxYear]
  const limits = limitsFor(taxYear)
  const isa = isaUse(record, taxYear)
  const pension = pensionUse(record, taxYear)
  const carried = carryForward(records, taxYear)
  const days = daysLeft(today)
  // Payments made between the last update and 5 April are easily missed, so ask for about two months
  const lastYearOpen = days > 300 && records?.[lastYear] && records[lastYear].updatedOn < taxYearStart(taxYear)

  return (
    <div className="card">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4">
        <p className="text-text-muted text-xs uppercase tracking-widest">Tax-year allowances {taxYear}</p>
        <div className="flex items-center gap-4 text-xs">
          <span className="text-text-primary">
            {days === 0 ? 'Last day today' : `${days} ${days === 1 ? 'day' : 'days'} left`}, until {fmtDate(taxYearEnd(taxYear))}
          </span>
          <button
            type="button"
            onClick={() => setEditingYear(taxYear)}
            className="text-text-muted hover:text-gold transition-colors"
          >
            ✎ Edit payments
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
        <Allowance title="ISA" limit={limits.isa} use={isa}>
          <p>Whatever is unused on 5 April is lost.</p>
        </Allowance>
        <Allowance title="Pension" limit={record?.pensionAllowance ?? limits.pension} use={pension} covered={carried.total}>
          {pension?.used > 0 && <p>{pensionParts(pension)}</p>}
          {carried.total > 0 ? (
            <p>
              Up to {fmt(Math.max(carried.total - (pension?.over ?? 0), 0))} more is unused from earlier years
              {carried.missing.length > 0 && ` (no figures for ${carried.missing.join(', ')})`}.
            </p>
          ) : (
            carried.missing.length > 0 && <p>Enter earlier years to see unused allowance you may carry forward.</p>
          )}
        </Allowance>
      </div>

      {lastYearOpen && (
        <p className="text-text-primary text-xs mt-4">
          Did you pay anything in just before 5 April?{' '}
          <button type="button" onClick={() => setEditingYear(lastYear)} className="text-gold underline">
            Check the {lastYear} totals
          </button>
        </p>
      )}
      <p className="text-text-muted text-xs mt-4">
        {record?.updatedOn && `Payments last changed on ${fmtDate(record.updatedOn)}. `}
        {!limits.confirmed && `The ${taxYear} limits are not in the app yet, so these are the latest known ones. `}
        Tax relief on your own pension payments is also limited to 100% of your earnings.
      </p>

      {editingYear && (
        <AllowanceModal
          records={records}
          taxYear={taxYear}
          initialYear={editingYear}
          onClose={() => setEditingYear(null)}
          onSaved={onSaved}
        />
      )}
    </div>
  )
}
