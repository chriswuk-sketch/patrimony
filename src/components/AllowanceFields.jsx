const FIELDS = [
  { key: 'isa', label: 'All your ISAs', hint: 'Cash, stocks and shares, and Lifetime ISAs together.' },
  {
    key: 'pensionNet',
    label: 'Pension, from your bank account',
    hint: 'What left your account. The 20% tax relief your provider claims is added for you.',
  },
  {
    key: 'pensionGross',
    label: 'Pension, through your employer',
    hint: 'Employer payments, salary sacrifice and your own payslip contributions, including any tax relief.',
  },
]

// Totals paid in so far in one tax year. values holds '' for an empty field.
export default function AllowanceFields({ idPrefix, values, onChange }) {
  return (
    <div className="space-y-3">
      {FIELDS.map(({ key, label, hint }) => (
        <div key={key}>
          <label className="label" htmlFor={`${idPrefix}-${key}`}>{label}</label>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted text-sm">£</span>
            <input
              id={`${idPrefix}-${key}`}
              type="number"
              value={values[key] ?? ''}
              onChange={(e) => onChange(key, e.target.value === '' ? '' : Number(e.target.value))}
              className="input-field pl-7"
              min="0"
              step="any"
              aria-describedby={`${idPrefix}-${key}-hint`}
            />
          </div>
          <p id={`${idPrefix}-${key}-hint`} className="text-text-muted text-xs mt-1">{hint}</p>
        </div>
      ))}
    </div>
  )
}

// What to send to the server: an emptied field is cleared, an untouched one is left out.
export const toRecord = (typed) =>
  Object.fromEntries(Object.entries(typed).map(([key, value]) => [key, value === '' ? null : value]))
