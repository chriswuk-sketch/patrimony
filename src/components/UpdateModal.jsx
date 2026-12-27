'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import PropertyValueField from './PropertyValueField'
import ProposalNote from './ProposalNote'
import AllowanceFields, { toRecord } from './AllowanceFields'
import { useQuotes } from './useQuotes'
import { buildProposals } from '@/lib/proposals'
import { outstandingMortgage, summariseWealth } from '@/lib/netWorth'
import { taxYearOf } from '@/lib/allowances'
import { fmtMonth, localToday, todayMonth } from '@/lib/months'

const fmt = (n) => (n < 0 ? '−£' : '£') + Math.round(Math.abs(n)).toLocaleString('en-GB')

const toNumber = (text) => (text === '' ? '' : Number(text))

function Section({ title, hint, children }) {
  return (
    <div className="space-y-3">
      <div className="border-b border-gold/20 pb-2">
        <h3 className="font-playfair text-gold text-sm font-semibold">{title}</h3>
        {hint && <p className="text-text-muted text-xs mt-0.5">{hint}</p>}
      </div>
      {children}
    </div>
  )
}

function NumberField({ id, label, value, onChange, prefix, required = true, children }) {
  return (
    <div>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="relative">
        {prefix && (
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">{prefix}</span>
        )}
        <input
          id={id}
          type="number"
          value={value ?? ''}
          onChange={(e) => onChange(toNumber(e.target.value))}
          className={`input-field ${prefix ? 'pl-7' : ''}`}
          min="0"
          step="any"
          required={required}
        />
      </div>
      {children}
    </div>
  )
}

// One line per calculated value. It opens by itself when the value needs a look, and stays
// open while the field is empty, because the browser can't point at a hidden field.
function CalculatedRow({ label, value, last, needsCheck, children }) {
  const [toggled, setToggled] = useState(null)
  const open = value === '' || (toggled ?? needsCheck)
  return (
    <div className="rounded-lg border border-white/5 bg-bg-dark">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setToggled(!open)}
        className="w-full flex items-center justify-between gap-4 px-3 py-2.5 text-left"
      >
        <span className="text-text-primary text-sm">
          {label}
          {needsCheck && <span className="text-amber-400 text-xs ml-2">Check this</span>}
        </span>
        <span className="text-right flex-shrink-0 text-sm tabular-nums">
          <span className="text-text-primary">{value === '' ? '—' : fmt(value)}</span>
          <span className="text-text-muted text-xs block">was {fmt(last)}</span>
        </span>
      </button>
      <div className={open ? 'px-3 pb-3' : 'hidden'}>{children}</div>
    </div>
  )
}

const holdingName = (h) => [h.institution, h.name || h.symbol].filter(Boolean).join(' — ')
const accountName = (a) => [a.institution, a.type].filter(Boolean).join(' — ')

export default function UpdateModal({ onClose, onSaved, wealth }) {
  const residence = wealth.property.primaryResidence
  const lastMortgage = outstandingMortgage(wealth).balance
  const holdings = useMemo(
    () => [
      ...wealth.isa.holdings.map((h) => ({ ...h, group: 'isa' })),
      ...wealth.pension.holdings.map((h) => ({ ...h, group: 'pension' })),
    ],
    [wealth]
  )

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirmingClose, setConfirmingClose] = useState(false)
  const [dirty, setDirty] = useState(false)

  // Only what the person typed is kept here. Everything else is calculated below.
  const [cash, setCash] = useState({})
  const [units, setUnits] = useState({})
  const [typedValues, setTypedValues] = useState({})
  const [typedMortgage, setTypedMortgage] = useState(null)
  const [property, setProperty] = useState({ value: residence.estimatedValue, month: undefined })

  const taxYear = taxYearOf(localToday())
  const [paidIn, setPaidIn] = useState({})

  const edit = (setter) => (id, value) => {
    setDirty(true)
    setter((prev) => ({ ...prev, [id]: value }))
  }

  const quotes = useQuotes(wealth)
  const proposals = useMemo(
    () => quotes && buildProposals(wealth, quotes, todayMonth(), units),
    [wealth, quotes, units]
  )

  // A fund with a ticker but no units yet gets a box too, which may stay empty
  const withUnits = holdings.filter((h) => h.units != null || h.symbol)
  const editUnits = (id, value) => {
    edit(setUnits)(id, value)
    // New units give a new value, also over one typed earlier
    setTypedValues(({ [id]: _, ...rest }) => rest)
  }

  const cashValue = (a) => cash[a.id] ?? a.value
  const unitValue = (h) => units[h.id] ?? h.units
  const holdingValue = (h) => typedValues[h.id] ?? proposals?.[h.group][h.id].value ?? h.value
  const mortgage = typedMortgage ?? proposals?.mortgage.value ?? lastMortgage

  const withValues = (items, valueOf) => items.map((item) => ({ ...item, value: valueOf(item) }))
  const before = summariseWealth(wealth).netWorth
  const after = summariseWealth({
    ...wealth,
    cash: { accounts: withValues(wealth.cash.accounts, cashValue) },
    isa: { holdings: withValues(wealth.isa.holdings, (h) => holdingValue({ ...h, group: 'isa' })) },
    pension: { holdings: withValues(wealth.pension.holdings, (h) => holdingValue({ ...h, group: 'pension' })) },
    property: { primaryResidence: { ...residence, estimatedValue: property.value, mortgageBalance: mortgage } },
    liabilities: { mortgage: { ...wealth.liabilities.mortgage, balance: mortgage } },
  }).netWorth
  const complete = ![
    ...wealth.cash.accounts.map(cashValue),
    ...holdings.map(holdingValue),
    ...withUnits.filter((h) => h.units != null).map(unitValue),
    property.value,
    mortgage,
  ].includes('')

  const requestClose = useCallback(() => {
    if (saving) return
    if (dirty) setConfirmingClose(true)
    else onClose()
  }, [dirty, saving, onClose])

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') requestClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [requestClose])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!proposals || saving) return
    setSaving(true)
    setError('')
    const byId = (items, valueOf) => Object.fromEntries(items.map((item) => [item.id, valueOf(item)]))
    try {
      const res = await fetch('/api/wealth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cashValues: byId(wealth.cash.accounts, cashValue),
          isaValues: byId(holdings.filter((h) => h.group === 'isa'), holdingValue),
          pensionValues: byId(holdings.filter((h) => h.group === 'pension'), holdingValue),
          unitValues: byId(withUnits, unitValue),
          propertyValue: property.value,
          propertyValueMonth: property.month,
          mortgageBalance: mortgage,
          ...(Object.keys(paidIn).length > 0 && { allowances: { [taxYear]: toRecord(paidIn) } }),
        }),
      })
      if (!res.ok) throw new Error('Save failed')
      onSaved(await res.json())
      onClose()
    } catch {
      setError('Failed to save. Please try again.')
      setSaving(false)
    }
  }

  const needsCheck = (p) => Boolean(p && (p.largeChange || p.status === 'kept'))

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && requestClose()}
    >
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-label="Monthly Update"
        className="bg-card-dark border border-card-border rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between p-5 border-b border-white/5 flex-shrink-0">
          <div>
            <h2 className="font-playfair text-xl text-text-primary">Monthly Update</h2>
            <p className="text-text-muted text-xs mt-0.5">{fmtMonth(todayMonth())}. Nothing changes until you save.</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={requestClose}
            className="text-text-muted hover:text-text-primary transition-colors w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/5"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-6">
          <Section title="Type these in">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              {wealth.cash.accounts.map((a) => (
                <NumberField
                  key={a.id}
                  id={`cash-${a.id}`}
                  label={accountName(a)}
                  prefix="£"
                  value={cashValue(a)}
                  onChange={(value) => edit(setCash)(a.id, value)}
                />
              ))}
            </div>
            {withUnits.length > 0 && (
              <>
                <p className="text-text-muted text-xs pt-1">
                  Units held, after any contributions, purchases or sales this month:
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                  {withUnits.map((h) => (
                    <NumberField
                      key={h.id}
                      id={`units-${h.id}`}
                      label={`${holdingName(h)} units`}
                      value={unitValue(h)}
                      required={h.units != null}
                      onChange={(value) => editUnits(h.id, value)}
                    />
                  ))}
                </div>
              </>
            )}
            {wealth.cash.accounts.length === 0 && withUnits.length === 0 && (
              <p className="text-text-muted text-xs">Add your accounts with ⚙ Manage on the Accounts tab.</p>
            )}
          </Section>

          <Section
            title="Paid in this tax year (optional)"
            hint={`Totals since 6 April ${taxYear.slice(0, 4)}, for your ISA and pension allowances. They don't change your net worth.`}
          >
            <AllowanceFields
              idPrefix="paid-in"
              values={{ ...wealth.allowances?.[taxYear], ...paidIn }}
              onChange={edit(setPaidIn)}
            />
          </Section>

          <Section title="Worked out for you" hint="Select a line to see how, or to type your own figure.">
            <div className="space-y-2">
              {holdings.map((h) => {
                const proposal = proposals?.[h.group][h.id]
                return (
                  <CalculatedRow
                    key={h.id}
                    label={holdingName(h)}
                    value={holdingValue(h)}
                    last={h.value}
                    needsCheck={needsCheck(proposal)}
                  >
                    <NumberField
                      id={`value-${h.id}`}
                      label="Value"
                      prefix="£"
                      value={holdingValue(h)}
                      onChange={(value) => edit(setTypedValues)(h.id, value)}
                    >
                      <ProposalNote proposal={proposal} />
                    </NumberField>
                  </CalculatedRow>
                )
              })}
              <CalculatedRow label="Home value" value={property.value} last={residence.estimatedValue}>
                <PropertyValueField
                  residence={residence}
                  value={property.value}
                  estimateMonth={property.month}
                  onChange={(value, month, byUser) => {
                    if (byUser) setDirty(true)
                    setProperty({ value, month })
                  }}
                />
              </CalculatedRow>
              <CalculatedRow
                label="Mortgage balance"
                value={mortgage}
                last={lastMortgage}
                needsCheck={needsCheck(proposals?.mortgage)}
              >
                <NumberField
                  id="mortgageBalance"
                  label="Balance (whole mortgage)"
                  prefix="£"
                  value={mortgage}
                  onChange={(value) => { setDirty(true); setTypedMortgage(value) }}
                >
                  <ProposalNote proposal={proposals?.mortgage} />
                </NumberField>
              </CalculatedRow>
            </div>
          </Section>
        </div>

        <div className="p-5 border-t border-white/5 flex-shrink-0 space-y-3">
          <div className="flex items-baseline justify-between gap-4" aria-live="polite">
            <p className="text-text-muted text-xs uppercase tracking-wide">Net worth</p>
            {proposals && complete ? (
              <p className="text-sm tabular-nums">
                <span className="text-text-muted">{fmt(before)} → </span>
                <span className="text-gold font-semibold">{fmt(after)}</span>
                <span className={`ml-2 ${after >= before ? 'text-green-400' : 'text-red-400'}`}>
                  {after >= before ? '▲' : '▼'} {fmt(Math.abs(after - before))}
                </span>
              </p>
            ) : (
              <p className="text-text-muted text-sm">{proposals ? 'Fill in the empty fields' : 'Calculating…'}</p>
            )}
          </div>
          {error && <p className="text-red-400 text-xs text-center">{error}</p>}
          {confirmingClose ? (
            <div className="flex items-center gap-3" role="alert">
              <p className="text-text-primary text-sm flex-1">Discard what you typed?</p>
              <button
                type="button"
                onClick={onClose}
                className="py-2.5 px-4 rounded-lg border border-red-500/40 text-red-400 text-sm"
              >
                Discard
              </button>
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmingClose(false)}
                className="py-2.5 px-4 rounded-lg bg-gold text-bg-dark text-sm font-semibold hover:bg-gold-light"
              >
                Keep editing
              </button>
            </div>
          ) : (
            <div className="flex gap-3">
              <button
                type="button"
                onClick={requestClose}
                className="flex-1 py-2.5 rounded-lg border border-white/10 text-text-muted text-sm hover:text-text-primary hover:border-white/20 transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !proposals}
                className="flex-1 py-2.5 rounded-lg bg-gold text-bg-dark text-sm font-semibold hover:bg-gold-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {saving ? 'Saving…' : proposals ? 'Save Update' : 'Calculating…'}
              </button>
            </div>
          )}
        </div>
      </form>
    </div>
  )
}
