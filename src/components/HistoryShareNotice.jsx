'use client'

import { useState } from 'react'

// Shown once ownership is set up while earlier months may still count the whole home.
export default function HistoryShareNotice({ count, onSettled }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const settle = async (choice) => {
    setSaving(true)
    setError('')
    try {
      const res = await fetch('/api/history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settleShares: choice }),
      })
      if (!res.ok) throw new Error('Save failed')
      onSettled(await res.json())
    } catch {
      setError('Failed to save. Please try again.')
      setSaving(false)
    }
  }

  return (
    <div className="rounded-xl bg-amber-500/5 border border-amber-500/20 p-5 space-y-3">
      <p className="text-text-primary text-sm">
        Does the property figure in {count === 1 ? 'the 1 earlier month' : `the ${count} earlier months`} count the
        whole home, or only your share?
      </p>
      <p className="text-text-muted text-xs">
        Changes over time are hidden until you choose, because the months may not be comparable. A backup of the
        history is kept in the data folder. Months that hold only a net worth total stay as they are.
      </p>
      <div className="flex flex-wrap gap-3">
        {[['apply', 'Whole home: apply my share'], ['keep', 'Already my share: keep them']].map(([choice, label]) => (
          <button
            key={choice}
            type="button"
            disabled={saving}
            onClick={() => settle(choice)}
            className="text-xs text-text-primary border border-white/20 hover:border-gold/60 rounded-lg px-4 py-2 disabled:opacity-50"
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p className="text-red-400 text-xs">{error}</p>}
    </div>
  )
}
