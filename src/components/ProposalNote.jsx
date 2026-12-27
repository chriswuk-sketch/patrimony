import { formatPrice } from '@/lib/prices'

const money = (n) =>
  '£' + Number(n ?? 0).toLocaleString('en-GB', { minimumFractionDigits: 0, maximumFractionDigits: 2 })

const shortDate = (iso) =>
  new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

const KEPT_REASONS = {
  'no-price': () => 'Price could not be fetched. Last value kept.',
  'not-gbp': (p) => `Price is in ${p.currency ?? 'an unknown currency'}, not pounds. Last value kept. Try the ticker of the pound listing, such as VWRP.L.`,
  'no-units': () => 'No units recorded. Add them under Manage on the Accounts tab to calculate this.',
  'no-symbol': () => 'No ticker or ISIN recorded. Add one under Manage on the Accounts tab to calculate this.',
  'no-schedule': () => 'Add your deposit, rate and term in Settings on the Property tab to calculate this.',
  'below-schedule': (p) =>
    `Your saved balance is below the repayment schedule (${money(p.scheduled)}), for example after an overpayment. Last value kept.`,
}

const PROBLEMS = ['no-price', 'not-gbp', 'below-schedule']

// Explains where the number in a monthly update field came from.
export default function ProposalNote({ proposal }) {
  if (!proposal) return <p className="text-text-muted text-xs mt-1 animate-pulse">Calculating…</p>
  const adjusted = proposal.status === 'kept' && proposal.value !== proposal.last

  if (proposal.status === 'kept') {
    const colour = PROBLEMS.includes(proposal.reason) ? 'text-amber-400' : 'text-text-muted'
    return <p className={`${colour} text-xs mt-1`}>{KEPT_REASONS[proposal.reason](proposal)}{adjusted && ' Adjusted for the units you changed.'}</p>
  }

  return (
    <div className="text-text-muted text-xs mt-1 space-y-0.5">
      {proposal.units != null ? (
        <p>
          {proposal.units.toLocaleString('en-GB', { maximumFractionDigits: 4 })} units ×{' '}
          {formatPrice(proposal.price, 'GBP')} ({shortDate(proposal.priceDate)})
        </p>
      ) : (
        <p>
          After {proposal.paymentsMade} payments of {money(proposal.monthlyPayment)}. Excludes overpayments
          and rate changes.
        </p>
      )}
      <p>Last saved: {money(proposal.last)}</p>
      {proposal.largeChange && (
        <p className="text-amber-400">Changed by more than 25%. Check the units and the ticker.</p>
      )}
    </div>
  )
}
