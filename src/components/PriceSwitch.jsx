import { PRICE_INDEX, indexIn, latestAnnualRate, priceFactor } from '@/lib/inflation'
import { addMonths, fmtMonth } from '@/lib/months'

const OPTIONS = [
  ['nominal', 'Nominal'],
  ['real', 'Inflation-adjusted'],
]

const pct = (fraction) => `${(fraction * 100).toFixed(1)}%`

function Basis({ inflation, baseMonth, firstMonth }) {
  if (inflation.status === 'failed') {
    return (
      <p className="text-red-400">
        The ONS price index could not be loaded, so these are nominal figures. Check your internet connection
        and select Inflation-adjusted again.
      </p>
    )
  }
  if (!inflation.series) return <p>Loading the ONS price index…</p>

  const { series, stale, fetchedAt } = inflation
  const lastPublished = series[series.length - 1].month
  const factor = priceFactor(firstMonth, baseMonth, series)
  const firstEstimate = addMonths(lastPublished, 1)
  return (
    <>
      <p>
        Earlier months are in {fmtMonth(baseMonth)} prices, using ONS{' '}
        <a href={PRICE_INDEX.page} target="_blank" rel="noreferrer" className="underline hover:text-gold">
          {PRICE_INDEX.name} ({PRICE_INDEX.id})
        </a>
        .{factor !== null && firstMonth < baseMonth && ` Prices rose ${pct(factor - 1)} since ${fmtMonth(firstMonth)}.`}
      </p>
      {indexIn(baseMonth, series)?.estimated && (
        <p>
          Published to {fmtMonth(lastPublished)}.{' '}
          {firstEstimate === baseMonth ? `${fmtMonth(baseMonth)} is` : `${fmtMonth(firstEstimate)} to ${fmtMonth(baseMonth)} are`}{' '}
          estimated at the latest 12-month rate, {pct(latestAnnualRate(series))}.
        </p>
      )}
      {stale && (
        <p>The ONS could not be reached, so this uses the copy saved on {new Date(fetchedAt).toLocaleDateString('en-GB')}.</p>
      )}
    </>
  )
}

// Chooses nominal or inflation-adjusted figures and, given the price index, says how earlier
// months are adjusted. The projection has no earlier months, so it leaves the index out.
export default function PriceSwitch({ value, onChange, inflation, baseMonth, firstMonth }) {
  return (
    <div>
      <div role="group" aria-label="Prices" className="inline-flex rounded-lg border border-white/10 p-0.5">
        {OPTIONS.map(([key, label]) => (
          <button
            key={key}
            onClick={() => onChange(key)}
            aria-pressed={value === key}
            className={`px-3 py-1 text-xs rounded-md transition-colors ${
              value === key ? 'bg-gold text-bg-dark font-semibold' : 'text-text-muted hover:text-text-primary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {value === 'real' && inflation && (
        <div className="text-text-muted text-xs mt-2 space-y-0.5 max-w-xl mx-auto">
          <Basis inflation={inflation} baseMonth={baseMonth} firstMonth={firstMonth} />
        </div>
      )}
    </div>
  )
}
