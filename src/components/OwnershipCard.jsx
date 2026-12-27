import { summariseWealth } from '@/lib/netWorth'
import { capitalRepaid, fmtShare, hasOwnership, ownershipShare } from '@/lib/ownership'

const fmt = (n) => (n < 0 ? '−£' : '£') + Math.round(Math.abs(n)).toLocaleString('en-GB')

// What part of the home counts towards net worth.
export default function OwnershipCard({ wealth, onEdit }) {
  const residence = wealth.property.primaryResidence
  const { share, homeValue, mortgage, mortgageEstimated, propertyEquity } = summariseWealth(wealth)

  if (!hasOwnership(residence)) {
    return (
      <div className="card-sm flex flex-wrap items-center justify-between gap-3 text-sm">
        <p className="text-text-muted">The whole home and mortgage count as yours in your net worth.</p>
        <button type="button" onClick={onEdit} className="text-gold hover:text-gold-light text-xs">
          Set your share
        </button>
      </div>
    )
  }

  const figures = [
    ['Equity, whole home', fmt(homeValue - mortgage)],
    ['Your share now', fmtShare(share)],
    ['In your net worth', fmt(propertyEquity)],
  ]
  return (
    <div className="card">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {figures.map(([label, value], i) => (
          <div key={label}>
            <p className="text-text-muted text-xs uppercase tracking-wide mb-1">{label}</p>
            <p className={`font-playfair text-xl font-semibold ${i === 2 ? 'text-gold' : 'text-text-primary'}`}>{value}</p>
          </div>
        ))}
      </div>
      <p className="text-text-muted text-xs mt-3">
        Your share is your {fmt(residence.ownership.myDeposit)} deposit plus the {fmt(capitalRepaid(residence, mortgage))} of
        mortgage repaid, divided by both deposits plus the mortgage repaid. It rises from{' '}
        {fmtShare(ownershipShare(residence, residence.purchasePrice))} at purchase to{' '}
        {fmtShare(ownershipShare(residence, 0))} when the mortgage is paid off.
      </p>
      {mortgageEstimated && (
        <p className="text-text-muted text-xs mt-2">
          No mortgage balance is saved yet, so this uses {fmt(mortgage)} from the repayment schedule. Your next monthly
          update saves it.
        </p>
      )}
    </div>
  )
}
