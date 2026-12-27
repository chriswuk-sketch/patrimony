'use client'

import { useState, useEffect, useRef } from 'react'
import { fmtMonth } from '@/lib/months'
import { estimatePropertyValue } from '@/lib/propertyEstimate'
import { loadHpi } from '@/lib/hpi'

const fmt = (n) => '£' + Math.round(n).toLocaleString('en-GB')

// Property value input for the monthly update, with the Land Registry estimate beside it.
// The estimate is filled in only if the saved value was itself an accepted estimate;
// a figure the person entered is never replaced unless they ask. onChange's third
// argument is true when the person made the change.
export default function PropertyValueField({ residence, value, estimateMonth, onChange }) {
  const [estimate, setEstimate] = useState(null)
  const [status, setStatus] = useState('idle')
  const edited = useRef(false)

  const { purchasePrice, purchaseDate, localAuthority, propertyType, valueSource } = residence ?? {}

  useEffect(() => {
    if (!purchasePrice || !purchaseDate || !localAuthority) return
    let cancelled = false
    setStatus('loading')
    loadHpi(localAuthority, propertyType)
      .then(({ data }) => {
        if (cancelled) return
        const latest = estimatePropertyValue({ purchasePrice, purchaseDate }, data)
        setEstimate(latest)
        setStatus('done')
        if (latest && valueSource === 'land-registry' && !edited.current) {
          onChange(latest.value, latest.month)
        }
      })
      .catch(() => { if (!cancelled) setStatus('error') })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [purchasePrice, purchaseDate, localAuthority, propertyType, valueSource])

  const handleInput = (e) => {
    edited.current = true
    onChange(e.target.value === '' ? '' : Number(e.target.value), undefined, true)
  }

  const useEstimate = () => {
    edited.current = true
    onChange(estimate.value, estimate.month, true)
  }

  return (
    <div>
      <label className="label" htmlFor="propertyValue">Property Value (whole home)</label>
      <div className="relative">
        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">£</span>
        <input
          id="propertyValue"
          type="number"
          name="propertyValue"
          value={value}
          onChange={handleInput}
          className="input-field pl-7"
          min="0"
          step="any"
          required
        />
      </div>
      <div className="text-text-muted text-xs mt-1.5" aria-live="polite">
        {status === 'loading' && 'Checking the Land Registry estimate…'}
        {status === 'error' && 'Land Registry estimate unavailable. Your last saved value is kept.'}
        {estimate && estimateMonth && `Land Registry estimate for ${fmtMonth(estimateMonth)}. Save to confirm, or type your own.`}
        {estimate && !estimateMonth && (
          <>
            Land Registry estimate for {fmtMonth(estimate.month)}: {fmt(estimate.value)}{' '}
            <button type="button" onClick={useEstimate} className="text-gold hover:text-gold-light">
              Use this
            </button>
          </>
        )}
      </div>
    </div>
  )
}
