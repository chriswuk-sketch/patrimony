// Button and field names are quoted as they appear on screen. Update them here if they change.
const Ui = ({ children }) => <strong className="text-text-primary font-medium">{children}</strong>

function Card({ title, children }) {
  return (
    <section className="card">
      <h2 className="font-playfair text-gold text-lg font-semibold mb-3">{title}</h2>
      <div className="text-text-muted text-sm leading-relaxed space-y-3">{children}</div>
    </section>
  )
}

const FIRST_SETUP = [
  <>
    On <Ui>Accounts</Ui>, use <Ui>⚙ Manage</Ui> on each card to add your savings accounts, ISA and pension
    holdings, and mortgage lender.
  </>,
  <>
    For each fund, enter the ticker or ISIN and the units you hold. The monthly update needs both to calculate
    a value. Use the ticker of the pound listing, such as VWRP.L.
  </>,
  <>
    On <Ui>Property</Ui>, press <Ui>Set up property tracking</Ui> (<Ui>⚙ Settings</Ui> once it is set up) and
    enter your purchase details, deposit, interest rate and term. These give the property estimate and the
    mortgage balance.
  </>,
]

const MONTHLY_STEPS = [
  <>
    If you bought or sold fund units, change <Ui>Units Held</Ui> first, under <Ui>⚙ Manage</Ui> on{' '}
    <Ui>Accounts</Ui>. This includes regular pension and ISA contributions.
  </>,
  <>
    Press <Ui>+ Monthly Update</Ui> at the top of the page.
  </>,
  <>Type in your savings balances.</>,
  <>
    Check the calculated ISA, pension and mortgage values, and the property value. You can type over any of
    them. Amber notes show what needs a closer look.
  </>,
  <>
    Press <Ui>Save Update</Ui>. Your net worth is recalculated and this month is added to the chart. Saving
    again in the same month replaces that month&apos;s point.
  </>,
]

const TABS = [
  ['Overview', 'Your net worth, the change since the last earlier month, and the trend. You can import older months from a CSV file here.'],
  ['Accounts', 'Every account and holding, with live fund prices. Changes under Manage count towards net worth at once, but reach the chart only with the next monthly update.'],
  ['Pension', 'A projection of your pension pot to retirement. The sliders are for trying things out and are not saved.'],
  ['Budget', 'Splits your monthly income into three pots. Separate from net worth. Press Save changes to keep your edits.'],
  ['Property', 'The Land Registry estimate, a 12-month projection and your equity. Choose whether the estimate or your own figure counts towards net worth.'],
]

const GOOD_TO_KNOW = [
  <>
    <Ui>Net worth</Ui> is cash, ISA, pension and property value, minus the mortgage.
  </>,
  <>
    <Ui>Overpaid your mortgage or changed rate?</Ui> The calculated balance assumes a fixed rate and no
    overpayments. Type in the balance from your lender each month instead.
  </>,
  <>
    <Ui>The property estimate</Ui> follows average prices in your local authority, 2 to 3 months behind. It
    knows nothing about your home&apos;s condition or lease.
  </>,
  <>
    <Ui>Back up your data.</Ui> Your figures exist only on this computer, in the <code>data</code> folder of the
    app. Copy <code>wealth.json</code>, <code>history.json</code> and <code>budget.json</code> somewhere safe
    from time to time.
  </>,
]

export default function GuideTab() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Each month">
          <ol className="list-decimal pl-5 space-y-2 marker:text-gold">
            {MONTHLY_STEPS.map((step, i) => <li key={i}>{step}</li>)}
          </ol>
        </Card>
        <Card title="First-time setup">
          <ol className="list-decimal pl-5 space-y-2 marker:text-gold">
            {FIRST_SETUP.map((step, i) => <li key={i}>{step}</li>)}
          </ol>
        </Card>
      </div>

      <Card title="What each tab does">
        <dl className="space-y-2">
          {TABS.map(([name, description]) => (
            <div key={name} className="sm:flex sm:gap-4">
              <dt className="text-text-primary font-medium sm:w-24 sm:flex-shrink-0">{name}</dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <Card title="Good to know">
        <ul className="list-disc pl-5 space-y-2 marker:text-gold">
          {GOOD_TO_KNOW.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      </Card>
    </div>
  )
}
