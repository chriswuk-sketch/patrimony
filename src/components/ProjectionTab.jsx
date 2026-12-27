'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmtMonth, monthLabelToSortKey } from '@/lib/months'
import { wealthMonth } from '@/lib/netWorth'
import { fmtShare } from '@/lib/ownership'
import { SCENARIOS, explainProjection, mortgagePlan, projectWealth, projectionSettings } from '@/lib/projection'
import { keyToLabel, monthTicks } from '@/lib/timeAxis'
import PriceSwitch from './PriceSwitch'

const fmt = (n) => (Math.round(n) < 0 ? '−£' : '£') + Math.round(Math.abs(n)).toLocaleString('en-GB')
const fmtAxis = (n) =>
  n === 0 ? '£0' : (n < 0 ? '−£' : '£') + (Math.abs(n) >= 1e6 ? `${+(Math.abs(n) / 1e6).toFixed(2)}m` : `${Math.round(Math.abs(n) / 1000)}k`)
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

const NAMES = { low: 'Low', central: 'Central', high: 'High' }
const COLORS = { low: '#4c8ec9', central: '#c9a84c', high: '#2f9e5b' }
const DASHES = { low: '2 4', central: undefined, high: '7 4' }
const PARTS = { cash: 'Cash', isa: 'ISA', pension: 'Pension', property: 'Home equity' }
const BASIS = { nominal: 'Nominal', real: 'Inflation-adjusted' }

const RATE_ROWS = [
  ['inflation', 'Inflation'],
  ['cash', 'Interest on cash'],
  ['isa', 'ISA growth'],
  ['pension', 'Pension growth'],
  ['property', 'Home price growth'],
]

const SAVE_DELAY_MS = 400
const MIN_RATE = -20
const MAX_RATE = 30

function LineSample({ scenario }) {
  return (
    <svg width="22" height="6" aria-hidden="true">
      <line x1="0" x2="22" y1="3" y2="3" stroke={COLORS[scenario]} strokeWidth="2" strokeDasharray={DASHES[scenario]} />
    </svg>
  )
}

// Keeps what is being typed, so that a half-typed '-' or '2.' isn't replaced. Clearing the
// box goes back to the usual value, which shows again on leaving it.
function NumberBox({ value, onChange, min, max, step, label, muted }) {
  const [draft, setDraft] = useState(null)
  const type = (text) => {
    setDraft(text)
    const number = Number(text)
    if (text === '') onChange(undefined)
    else if (Number.isFinite(number) && number >= min && number <= max) onChange(number)
  }
  return (
    <input
      type="number"
      aria-label={label}
      className={`input-field text-right ${muted ? '!text-text-muted' : ''}`}
      min={min}
      max={max}
      step={step}
      value={draft ?? value}
      onChange={(e) => type(e.target.value)}
      onBlur={() => setDraft(null)}
    />
  )
}

function ProjectionTooltip({ active, payload }) {
  if (!active || !payload?.length) return null
  const point = payload[0].payload
  return (
    <div className="bg-card-dark border border-card-border rounded-lg px-3 py-2 text-sm min-w-[170px]">
      <p className="text-text-muted mb-2">{fmtMonth(point.month)}</p>
      {[...SCENARIOS].reverse().map((scenario) => (
        <div key={scenario} className="flex items-center gap-2 text-xs mb-0.5">
          <LineSample scenario={scenario} />
          <span className="text-text-muted">{NAMES[scenario]}</span>
          <span className="text-text-primary font-mono ml-auto">{fmt(point[scenario])}</span>
        </div>
      ))}
    </div>
  )
}

export default function ProjectionTab({ wealth, onWealthUpdate, priceBasis, onPriceBasisChange }) {
  const [selected, setSelected] = useState('central')
  const [saveFailed, setSaveFailed] = useState(false)
  const real = priceBasis === 'real'

  const settings = useMemo(() => projectionSettings(wealth, new Date()), [wealth])
  const points = useMemo(
    () => Object.fromEntries(SCENARIOS.map((s) => [s, projectWealth(wealth, settings, s)])),
    [wealth, settings]
  )
  const plan = useMemo(() => mortgagePlan(wealth), [wealth])
  const explained = useMemo(() => explainProjection(points[selected], real), [points, selected, real])

  // Changes show at once and are saved shortly after the last one, or on leaving the tab.
  const pending = useRef(null)
  const timer = useRef(null)
  const flush = () => {
    clearTimeout(timer.current)
    if (!pending.current) return
    const body = JSON.stringify(pending.current)
    pending.current = null
    fetch('/api/wealth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })
      .then((res) => setSaveFailed(!res.ok), () => setSaveFailed(true))
  }
  useEffect(() => flush, [])

  const save = (changes) => {
    pending.current = { ...pending.current, ...changes }
    const { projection, pensionProjection } = changes
    onWealthUpdate({
      ...wealth,
      ...(projection && { projection }),
      ...(pensionProjection && { pension: { ...wealth.pension, projection: pensionProjection } }),
    })
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, SAVE_DELAY_MS)
  }
  const setOwn = (changes) => save({ projection: { ...wealth.projection, ...changes } })
  const setPension = (changes) => save({ pensionProjection: { ...wealth.pension.projection, ...changes } })
  const setRate = (scenario, rate, value) => {
    if (scenario === 'central' && rate === 'pension') return setPension({ growthRate: value })
    const scenarios = wealth.projection?.scenarios
    setOwn({ scenarios: { ...scenarios, [scenario]: { ...scenarios?.[scenario], [rate]: value } } })
  }
  const isEdited = (scenario, rate) =>
    scenario === 'central' && rate === 'pension'
      ? wealth.pension.projection?.growthRate != null
      : wealth.projection?.scenarios?.[scenario]?.[rate] != null
  const anyEdited = Object.values(wealth.projection?.scenarios ?? {}).some((rates) =>
    Object.values(rates).some((rate) => rate != null)
  )

  const valueAt = (point, basis) => point.netWorth * (basis === 'real' ? point.deflator : 1)
  const chartData = points.central.map((point, i) => ({
    month: point.month,
    time: monthLabelToSortKey(fmtMonth(point.month)),
    ...Object.fromEntries(SCENARIOS.map((s) => [s, valueAt(points[s][i], priceBasis)])),
  }))
  const firstTime = chartData[0].time
  const lastTime = chartData[chartData.length - 1].time

  const base = fmtMonth(wealthMonth(wealth))
  const end = fmtMonth(points.central[points.central.length - 1].month)
  const today = points.central[0].netWorth
  const repaidTime = plan?.known ? firstTime + plan.paidOffAfter : null
  const mortgageEnds = repaidTime != null && repaidTime <= lastTime

  return (
    <div className="space-y-6">
      {/* Horizon */}
      <div className="card">
        <div className="flex justify-between items-baseline mb-2">
          <label htmlFor="projection-years" className="text-xs text-text-muted uppercase tracking-wide">
            Years ahead
          </label>
          <span className="font-playfair text-lg text-gold">
            {plural(settings.years, 'year')}, to {end}
          </span>
        </div>
        <input
          id="projection-years"
          type="range"
          min={1}
          max={settings.maxYears}
          value={settings.years}
          onChange={(e) => setOwn({ years: Number(e.target.value) })}
          className="w-full"
        />
        <p className="text-text-muted text-xs mt-2">
          {settings.retireAge
            ? `Runs at most to retirement at ${settings.retireAge}, as set on the Pension tab, because withdrawals are not modelled.`
            : 'Set your current age on the Pension tab to stop the projection at retirement. Withdrawals are not modelled.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <PriceSwitch value={priceBasis} onChange={onPriceBasisChange} />
        {real && (
          <p className="text-text-muted text-xs">
            In {base} prices, using the inflation rate assumed in each scenario below.
          </p>
        )}
      </div>

      {/* Results, which also choose the scenario explained below */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {SCENARIOS.map((scenario) => {
          const last = points[scenario][points[scenario].length - 1]
          return (
            <button
              key={scenario}
              aria-pressed={selected === scenario}
              onClick={() => setSelected(scenario)}
              className={`card text-center py-6 transition-colors hover:border-white/30 ${
                selected === scenario ? '!border-gold/60' : ''
              }`}
            >
              <span className="flex items-center justify-center gap-2 text-text-muted text-xs uppercase tracking-widest mb-2">
                <LineSample scenario={scenario} />
                {NAMES[scenario]}
              </span>
              <span className="block font-playfair text-3xl font-bold text-text-primary mb-1">
                {fmt(valueAt(last, priceBasis))}
              </span>
              <span className="block text-text-muted text-xs">
                {BASIS[real ? 'nominal' : 'real']}: {fmt(valueAt(last, real ? 'nominal' : 'real'))}
              </span>
            </button>
          )
        })}
      </div>

      {/* Chart */}
      <div className="card">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <p className="text-text-muted text-xs uppercase tracking-widest">
            Net worth, {real ? `in ${base} prices` : 'nominal'}
          </p>
          <div className="flex items-center gap-4 text-xs text-text-muted">
            {SCENARIOS.map((scenario) => (
              <span key={scenario} className="flex items-center gap-1.5">
                <LineSample scenario={scenario} />
                {NAMES[scenario]}
              </span>
            ))}
          </div>
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData} margin={{ top: 18, right: 30, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="#ffffff0d" vertical={false} />
            <XAxis
              dataKey="time"
              type="number"
              domain={['dataMin', 'dataMax']}
              ticks={monthTicks(firstTime, lastTime)}
              tickFormatter={keyToLabel}
              interval="preserveStartEnd"
              tick={{ fill: '#8a8070', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fill: '#8a8070', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              tickFormatter={fmtAxis}
              width={60}
            />
            <Tooltip content={<ProjectionTooltip />} />
            {mortgageEnds && (
              <ReferenceLine
                x={repaidTime}
                stroke="#8a8070"
                strokeOpacity={0.5}
                strokeDasharray="3 3"
                label={{
                  value: 'Mortgage repaid',
                  fill: '#8a8070',
                  fontSize: 10,
                  position: repaidTime - firstTime > (lastTime - firstTime) / 2 ? 'insideTopRight' : 'insideTopLeft',
                }}
              />
            )}
            {SCENARIOS.map((scenario) => (
              <Line
                key={scenario}
                dataKey={scenario}
                stroke={COLORS[scenario]}
                strokeWidth={2}
                strokeDasharray={DASHES[scenario]}
                dot={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
        <p className="text-text-muted text-xs mt-3">
          Net worth in {base}: {fmt(today)}. Each scenario assumes the same rates every year. They are not a
          confidence interval, and real markets will not move this smoothly.
        </p>
      </div>

      {/* Where it comes from */}
      <div className="card overflow-x-auto">
        <p className="text-text-muted text-xs uppercase tracking-widest mb-4">
          Where the {NAMES[selected].toLowerCase()} figure comes from, {real ? `in ${base} prices` : 'nominal'}
        </p>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-text-muted text-xs text-right">
              <th className="text-left font-normal pb-2">Part</th>
              <th className="font-normal pb-2 pl-3">{base}</th>
              <th className="font-normal pb-2 pl-3">Paid in</th>
              <th className="font-normal pb-2 pl-3">Growth</th>
              <th className="font-normal pb-2 pl-3">{end}</th>
            </tr>
          </thead>
          <tbody className="tabular-nums text-right text-text-primary">
            {[...explained.rows, { kind: 'total', ...explained.total }].map((row) => (
              <tr key={row.kind} className={`border-t border-white/5 ${row.kind === 'total' ? 'font-semibold' : ''}`}>
                <td className="text-left py-2">{PARTS[row.kind] ?? 'Net worth'}</td>
                {[row.today, row.paidIn, row.growth, row.end].map((n, i) => (
                  <td key={i} className="py-2 pl-3 whitespace-nowrap">{fmt(n)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-text-muted text-xs mt-3">
          For the home, paid in is the mortgage capital repaid, and growth is the change in price and in your
          share. {real && 'Growth is after inflation, and each payment is adjusted from the year it is made.'}
        </p>
      </div>

      {/* Assumptions */}
      <div className="card space-y-6">
        <div className="flex items-center justify-between">
          <p className="text-text-muted text-xs uppercase tracking-widest">Assumptions</p>
          {anyEdited && (
            <button
              onClick={() => setOwn({ scenarios: undefined })}
              className="text-xs text-text-muted hover:text-gold transition-colors"
            >
              Reset rates
            </button>
          )}
        </div>
        {saveFailed && <p className="text-red-400 text-xs">These settings could not be saved.</p>}

        <div>
          <div className="grid grid-cols-[minmax(6rem,1.4fr)_repeat(3,minmax(4rem,1fr))] gap-x-3 gap-y-2 items-center text-sm">
            <span className="text-text-muted text-xs">% a year</span>
            {SCENARIOS.map((s) => (
              <span key={s} className="text-text-muted text-xs text-right pr-3">{NAMES[s]}</span>
            ))}
            {RATE_ROWS.map(([rate, name]) => [
              <span key={rate} className="text-text-primary">{name}</span>,
              ...SCENARIOS.map((s) => (
                <NumberBox
                  key={`${rate}-${s}`}
                  label={`${name}, ${NAMES[s].toLowerCase()} scenario, % a year`}
                  value={settings.scenarios[s][rate]}
                  muted={!isEdited(s, rate)}
                  min={MIN_RATE}
                  max={MAX_RATE}
                  step={0.5}
                  onChange={(value) => setRate(s, rate, value)}
                />
              )),
            ])}
          </div>
          <p className="text-text-muted text-xs mt-3">
            Grey rates are starting values that you have not changed. The low and high ones move with the central
            rate. Clear a box to go back to its starting value. Central pension growth is the rate on the Pension
            tab, and central inflation is also used there.
          </p>
        </div>

        <div>
          <p className="text-text-primary text-sm mb-3">Money you add</p>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              ['Cash, £ a month', settings.monthlyCash, 50, 100000, (v) => setOwn({ monthlyCash: v })],
              ['ISA, £ a month', settings.monthlyIsa, 50, 100000, (v) => setOwn({ monthlyIsa: v })],
              ['Pension, £ a month', settings.monthlyPension, 50, 100000, (v) => setPension({ monthlyContrib: v })],
              ['Yearly rise, %', settings.contributionRise, 0.5, MAX_RATE, (v) => setPension({ contribGrowthRate: v })],
            ].map(([label, value, step, max, onChange]) => (
              <div key={label}>
                <span className="label">{label}</span>
                <NumberBox label={label} value={value} min={0} max={max} step={step} onChange={onChange} />
              </div>
            ))}
          </div>
          <p className="text-text-muted text-xs mt-3">
            The pension amount and the yearly rise are shared with the Pension tab. The rise applies to all three
            amounts.
          </p>
        </div>

        <div className="text-text-muted text-xs leading-relaxed space-y-1.5 border-t border-white/5 pt-4">
          <p>
            {!plan && 'No mortgage is outstanding.'}
            {plan && !plan.known &&
              `The mortgage stays at ${fmt(plan.balance)}, because its repayments can't be worked out. Check the purchase date, deposit, interest rate and term under Property > Settings.`}
            {plan?.known &&
              `Mortgage: ${fmt(plan.balance)} is repaid at ${fmt(plan.payment)} a month and a fixed ${plan.rate}%, with no overpayments, until ${keyToLabel(firstTime + plan.paidOffAfter)}.`}
            {mortgageEnds && ' After that, the payments you no longer make are not added to your savings.'}
          </p>
          {points.central[0].share < 1 && (
            <p>
              Your share of the home rises from {fmtShare(points.central[0].share)} to{' '}
              {fmtShare(points.central[points.central.length - 1].share)} by {end}, because the mortgage capital
              repaid counts as yours.
            </p>
          )}
          <p>
            Not included: tax on interest or on pension income, contribution limits, fees, a lease getting shorter,
            and one-off spending.
          </p>
        </div>
      </div>

      {/* Table view */}
      <details className="card">
        <summary className="text-text-muted text-xs uppercase tracking-widest cursor-pointer hover:text-gold">
          {NAMES[selected]} scenario year by year
        </summary>
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-xs text-right tabular-nums">
            <thead>
              <tr className="text-text-muted">
                <th className="text-left font-normal pb-2">Month</th>
                {['Cash', 'ISA', 'Pension', 'Home equity', 'Net worth', 'Home value', 'Mortgage'].map((h) => (
                  <th key={h} className="font-normal pb-2 pl-3">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="text-text-primary">
              {points[selected].map((p) => (
                <tr key={p.month} className="border-t border-white/5">
                  <td className="text-left py-1.5 whitespace-nowrap">{fmtMonth(p.month)}</td>
                  {[p.cash, p.isa, p.pension, p.property, p.netWorth, p.homeValue, p.mortgage].map((n, i) => (
                    <td key={i} className="py-1.5 pl-3 whitespace-nowrap">{fmt(n * (real ? p.deflator : 1))}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-text-muted text-xs mt-3">Home value and mortgage are for the whole home.</p>
        </div>
      </details>
    </div>
  )
}
