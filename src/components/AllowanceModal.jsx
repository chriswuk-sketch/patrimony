'use client'

import { useState } from 'react'
import AllowanceFields, { toRecord } from './AllowanceFields'
import { editableYears, limitsFor } from '@/lib/allowances'

export default function AllowanceModal({ records, taxYear, initialYear = taxYear, onClose, onSaved }) {
  const [year, setYear] = useState(initialYear)
  // Typed figures by tax year, so that changing the year doesn't lose them
  const [typed, setTyped] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const years = editableYears(taxYear)
  const values = { ...records?.[year], ...typed[year] }
  const edit = (key, value) => setTyped((prev) => ({ ...prev, [year]: { ...prev[year], [key]: value } }))

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const allowances = Object.fromEntries(Object.entries(typed).map(([y, fields]) => [y, toRecord(fields)]))
      const res = await fetch('/api/wealth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ allowances }),
      })
      if (!res.ok) throw new Error('Save failed')
      onSaved(await res.json())
      onClose()
    } catch {
      setError('Failed to save. Please try again.')
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop">
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-label="ISA and pension payments"
        className="bg-card-dark border border-card-border rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between p-5 border-b border-white/5 flex-shrink-0">
          <div>
            <h2 className="font-playfair text-xl text-text-primary">ISA and pension payments</h2>
            <p className="text-text-muted text-xs mt-0.5">Totals for the whole tax year, 6 April to 5 April.</p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="text-text-muted hover:text-text-primary transition-colors w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/5"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-5">
          <div>
            <label className="label" htmlFor="allowance-year">Tax year</label>
            <select
              id="allowance-year"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="input-field"
            >
              {(years.includes(taxYear) ? years : [taxYear, ...years]).map((y) => (
                <option key={y} value={y}>{y}{y === taxYear ? ' (current)' : ''}</option>
              ))}
            </select>
          </div>

          <AllowanceFields idPrefix="allowance" values={values} onChange={edit} />

          <div>
            <label className="label" htmlFor="allowance-pensionAllowance">Your pension allowance, if lower</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">£</span>
              <input
                id="allowance-pensionAllowance"
                type="number"
                value={values.pensionAllowance ?? ''}
                placeholder={String(limitsFor(year).pension)}
                onChange={(e) => edit('pensionAllowance', e.target.value === '' ? '' : Number(e.target.value))}
                className="input-field pl-7"
                min="0"
                max={limitsFor(year).pension}
                step="any"
              />
            </div>
            <p className="text-text-muted text-xs mt-1">
              Leave empty unless your income is above £200,000 or you have already taken money flexibly from a
              pension.{' '}
              <a
                href="https://www.gov.uk/tax-on-your-private-pension/annual-allowance"
                target="_blank"
                rel="noreferrer"
                className="text-gold underline"
              >
                Check on GOV.UK
              </a>
            </p>
          </div>
        </div>

        <div className="p-5 border-t border-white/5 flex-shrink-0 space-y-3">
          {error && <p className="text-red-400 text-xs text-center">{error}</p>}
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-lg border border-white/10 text-text-muted text-sm hover:text-text-primary hover:border-white/20 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || Object.keys(typed).length === 0}
              className="flex-1 py-2.5 rounded-lg bg-gold text-bg-dark text-sm font-semibold hover:bg-gold-light transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Saving…' : 'Save payments'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
