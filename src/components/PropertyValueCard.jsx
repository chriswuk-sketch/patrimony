'use client'

import { useState } from 'react'
import { fmtMonth } from '@/lib/months'

const fmt = (n) => '£' + Math.round(n).toLocaleString('en-GB')

// Shows the home value used in net worth, before the ownership share is applied, and lets the person
// switch it to the Land Registry estimate or to their own figure.
export default function PropertyValueCard({ residence, estimate, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [ownValue, setOwnValue] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const current = Number(residence.estimatedValue) || 0
  const usingEstimate = residence.valueSource === 'land-registry'
  const upToDate = usingEstimate && estimate?.month === residence.valueMonth && estimate?.value === current
  const difference = estimate ? estimate.value - current : 0

  const save = async (body) => {
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/wealth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error('Save failed')
      onSaved?.(await res.json())
      setEditing(false)
    } catch {
      setError('Failed to save. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  const submitOwn = (e) => {
    e.preventDefault()
    if (Number(ownValue) > 0) save({ propertyValue: Number(ownValue) })
  }

  return (
    <div className="card flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-text-muted text-xs uppercase tracking-widest mb-1">Home value</p>
        <p className="font-playfair text-2xl font-bold text-text-primary">{fmt(current)}</p>
        <p className="text-text-muted text-xs mt-1">
          {usingEstimate
            ? `Land Registry estimate for ${fmtMonth(residence.valueMonth)}`
            : 'Your own figure'}
        </p>
      </div>

      <div className="flex flex-col items-end gap-2">
        {estimate && !upToDate && (
          <p className="text-text-muted text-xs">
            Land Registry estimate for {fmtMonth(estimate.month)}:{' '}
            <span className="text-text-primary">{fmt(estimate.value)}</span>
            {difference !== 0 && ` (${difference > 0 ? '+' : '−'}${fmt(Math.abs(difference))})`}
          </p>
        )}
        {editing ? (
          <form onSubmit={submitOwn} className="flex items-center gap-2">
            <input
              type="number"
              aria-label="Your own property value"
              value={ownValue}
              onChange={(e) => setOwnValue(e.target.value)}
              className="input-field w-36"
              min="1"
              step="any"
              required
              autoFocus
            />
            <button type="submit" disabled={saving} className="bg-gold hover:bg-gold-light text-bg-dark text-xs font-semibold px-3 py-2 rounded-lg disabled:opacity-50">
              Save
            </button>
            <button type="button" onClick={() => setEditing(false)} className="text-text-muted hover:text-text-primary text-xs px-2 py-2">
              Cancel
            </button>
          </form>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => { setOwnValue(String(current)); setEditing(true) }}
              className="text-xs text-text-muted hover:text-text-primary border border-white/10 hover:border-white/20 rounded-lg px-3 py-2"
            >
              Enter my own value
            </button>
            {estimate && !upToDate && (
              <button
                type="button"
                disabled={saving}
                onClick={() => save({ propertyValue: estimate.value, propertyValueMonth: estimate.month })}
                className="bg-gold hover:bg-gold-light text-bg-dark text-xs font-semibold px-3 py-2 rounded-lg disabled:opacity-50"
              >
                Use estimate
              </button>
            )}
          </div>
        )}
        {error && <p className="text-red-400 text-xs">{error}</p>}
      </div>
    </div>
  )
}
