import { changeByCategory, changeByCause, withInflation } from '@/lib/changes'

const fmtChange = (n) =>
  (Math.round(n) > 0 ? '+£' : Math.round(n) < 0 ? '−£' : '£') + Math.round(Math.abs(n)).toLocaleString('en-GB')

const colour = (n) =>
  Math.round(n) > 0 ? 'text-green-400' : Math.round(n) < 0 ? 'text-red-400' : 'text-text-muted'

function Rows({ title, rows, total }) {
  return (
    <div>
      <p className="text-text-primary text-sm font-medium mb-2">{title}</p>
      <dl className="text-sm">
        {[...rows, { key: 'total', label: 'Total', amount: total }].map(({ key, label, amount }) => (
          <div
            key={key}
            className={`flex justify-between gap-4 py-1.5 ${key === 'total' ? 'border-t border-white/10 font-semibold' : ''}`}
          >
            <dt className={key === 'total' ? 'text-text-primary' : 'text-text-muted'}>{label}</dt>
            <dd className={`tabular-nums ${colour(amount)}`}>{fmtChange(amount)}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

// Why net worth moved: where the change happened, and what caused it. With
// previousReal, the earlier month in current prices, the change is after inflation.
export default function ChangeCard({ previous, previousReal, current }) {
  const start = previousReal ?? previous
  const categories = changeByCategory(start, current)
  if (!categories) return null
  const nominalCauses = changeByCause(previous, current)
  const causes = previousReal ? withInflation(nominalCauses, previous.netWorth, previousReal.netWorth) : nominalCauses
  const total = current.netWorth - start.netWorth

  return (
    <div className="card">
      <p className="text-text-muted text-xs uppercase tracking-widest mb-4">
        What changed since {previous.month}{previousReal && ', after inflation'}
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-6">
        <Rows title="Where" rows={categories} total={total} />
        {causes ? (
          <Rows title="Why" rows={causes} total={total} />
        ) : (
          <div>
            <p className="text-text-primary text-sm font-medium mb-2">Why</p>
            <p className="text-text-muted text-sm leading-relaxed">
              {previous.month} has no record of fund units, home value or mortgage. Monthly updates now save them, so
              from the next one after this you will see what you paid in, market movement and mortgage repaid.
            </p>
          </div>
        )}
      </div>
      {causes && (
        <p className="text-text-muted text-xs mt-4">
          Interest counts as cash saved. Money paid in is the change in units at the average of the two prices, so it
          relies on the units you enter each month.
          {previousReal && ` Lost to inflation is what your ${previous.month} net worth would have had to grow by to buy the same.`}
        </p>
      )}
    </div>
  )
}
