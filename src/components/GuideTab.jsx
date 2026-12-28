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
    a value. Use the ticker of the pound listing, such as VWRP. <Ui>Test price</Ui> shows the price it finds, and
    the London listing it used (VWRP.L) if you left out the .L. For a Scottish Widows pension fund, enter the
    ISIN from its factsheet and check that <Ui>Test price</Ui> names your exact fund and series, such as CS8.
  </>,
  <>
    On <Ui>Property</Ui>, press <Ui>Set up property tracking</Ui> (<Ui>⚙ Settings</Ui> once it is set up) and
    enter your purchase details, deposit, interest rate and term. These give the property estimate and the
    mortgage balance.
  </>,
  <>
    If you own the home with someone else, enter <Ui>Your part of the deposit</Ui> in the same place. Only your
    share of the equity then counts.
  </>,
  <>
    Set your age and pension contributions on <Ui>Pension</Ui>. Then enter what you add to cash and your ISA each
    month under <Ui>Assumptions</Ui> on <Ui>Projection</Ui>. Both start at £0.
  </>,
  <>
    Press <Ui>Set up backups</Ui> at the top of the page and confirm your Google Drive folder. This needs Google
    Drive for desktop on this computer.
  </>,
]

const MONTHLY_STEPS = [
  <>
    Press <Ui>+ Monthly Update</Ui> at the top of the page.
  </>,
  <>
    Type in your savings balances and the fund units you now hold. Units go up with every pension and ISA
    contribution, and they are how the app tells money you paid in from market movement.
  </>,
  <>
    Under <Ui>Paid in this tax year</Ui>, update the totals paid into your ISAs and pension since 6 April. Your
    provider usually shows them. This is optional and only feeds the allowance tracker.
  </>,
  <>
    Look over the values under <Ui>Worked out for you</Ui>. Lines marked <Ui>Check this</Ui> open by
    themselves. Select any other line to see how it was calculated or to type your own figure.
  </>,
  <>
    Compare the old and new net worth at the bottom of the form.
  </>,
  <>
    Press <Ui>Save Update</Ui>. The Overview then shows what changed and why, and this month is added to the chart. Saving
    again in the same month replaces that month&apos;s point. If backups are on, a dated copy goes to your Google
    Drive.
  </>,
]

const TABS = [
  ['Overview', 'Your net worth, what changed since the last earlier month and why, your ISA and pension allowances, the trend, and a breakdown into cash, housing and equities. Housing is your share of the home after the mortgage; equities are your investments and pensions together. Accessible is cash and ISA; locked up is pensions and home equity. Switch between Nominal and Inflation-adjusted here, and import older months from a CSV file.'],
  ['Accounts', 'Every account and holding, with live fund prices. Changes under Manage count towards net worth at once, but reach the chart only with the next monthly update.'],
  ['Pension', 'A projection of your pension pot to retirement. Your slider settings are saved.'],
  ['Property', 'The Land Registry estimate, a 12-month projection, your equity and your share of it. Choose whether the estimate or your own figure counts towards net worth.'],
  ['Projection', 'Your whole net worth in future years, in a low, a central and a high scenario. Select a scenario to see where its figure comes from. Every rate and the money you add each month can be changed under Assumptions.'],
]

const GOOD_TO_KNOW = [
  <>
    <Ui>Net worth</Ui> is cash, ISA, pension and your share of the home&apos;s value minus the mortgage.
  </>,
  <>
    <Ui>Your share of the home</Ui> follows the money paid in: your deposit plus all mortgage capital repaid,
    divided by both deposits plus the capital repaid. It rises as the mortgage is paid off.
  </>,
  <>
    <Ui>Overpaid your mortgage or changed rate?</Ui> The calculated balance assumes a fixed rate and no
    overpayments. Type in the balance from your lender each month instead.
  </>,
  <>
    <Ui>ISA and pension allowances</Ui> run from 6 April to 5 April. Unused ISA allowance is lost. Unused pension
    allowance can be carried forward for three years if you were in a pension scheme then, but not if you have
    already taken money flexibly from a pension. Use <Ui>✎ Edit payments</Ui> on the Overview for earlier years or a lower
    pension allowance. The tracker doesn&apos;t cover final salary or career average pensions.
  </>,
  <>
    <Ui>Inflation-adjusted</Ui> restates earlier months in the prices of your latest update, using the ONS price
    index CPIH, which includes homeowners&apos; housing costs. Today&apos;s net worth is the same in both views.
    The ONS publishes about three weeks after each month ends, so the newest month is often an estimate and
    can move slightly later.
  </>,
  <>
    <Ui>The property estimate</Ui> follows average prices in your local authority, 2 to 3 months behind. It
    knows nothing about your home&apos;s condition or lease.
  </>,
  <>
    <Ui>The projection scenarios</Ui> are fixed rates that you choose, not forecasts or a confidence interval. They
    stop at retirement, because withdrawals are not modelled.
  </>,
  <>
    <Ui>Backups</Ui> are at the bottom of every page, where you can also restore an earlier copy. Only a monthly
    update makes one by itself, so press <Ui>Back up now</Ui> after changing accounts or importing months. A red
    message appears if a backup fails. Old copies are never deleted.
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
