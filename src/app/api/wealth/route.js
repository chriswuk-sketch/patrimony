import { NextResponse } from 'next/server'
import { withPropertyValue } from '@/lib/propertyEstimate'
import fs from 'fs'
import path from 'path'
import { readHistory, mergeHistory, writeHistory, localDate } from '@/lib/history'
import { buildSnapshot } from '@/lib/snapshot'
import { runBackup } from '@/lib/backup'
import { mergeAllowances } from '@/lib/allowances'

const dataPath = path.join(process.cwd(), 'data', 'wealth.json')

// A blank or non-numeric value must never reach the data file: the totals are
// summed with +, so a stored '' turns them into string concatenation.
function numberOr(value, fallback) {
  return Number.isFinite(value) ? value : fallback
}

export async function GET() {
  try {
    const raw = fs.readFileSync(dataPath, 'utf8')
    const data = JSON.parse(raw)
    return NextResponse.json(data)
  } catch (error) {
    return NextResponse.json({ error: 'Failed to read wealth data' }, { status: 500 })
  }
}

export async function POST(request) {
  try {
    const now = new Date()
    const body = await request.json()
    const raw = fs.readFileSync(dataPath, 'utf8')
    const existing = JSON.parse(raw)

    // Projection settings are not a wealth update, so the date stays as it is
    if (body.pensionProjection || body.projection) {
      const updated = {
        ...existing,
        ...(body.projection && { projection: body.projection }),
        ...(body.pensionProjection && {
          pension: { ...existing.pension, projection: body.pensionProjection },
        }),
      }
      fs.writeFileSync(dataPath, JSON.stringify(updated, null, 2))
      return NextResponse.json(updated)
    }

    // Payments into the ISA and pension don't change any balance, so on their own they leave
    // the date as it is. The monthly update sends them together with the balances.
    const allowances = mergeAllowances(existing.allowances, body.allowances, localDate(now))
    if (body.allowances && Object.keys(body).length === 1) {
      const updated = { ...existing, allowances }
      fs.writeFileSync(dataPath, JSON.stringify(updated, null, 2))
      return NextResponse.json(updated)
    }

    const unitsFor = (h) => numberOr(body.unitValues?.[h.id], h.units)

    // Cash: full replace (manage modal) takes priority over per-id value updates (monthly modal)
    let updatedCash
    if (body.cashAccounts) {
      updatedCash = { accounts: body.cashAccounts }
    } else if (body.cashValues) {
      updatedCash = {
        accounts: existing.cash.accounts.map((a) => ({
          ...a,
          value: numberOr(body.cashValues[a.id], a.value),
        })),
      }
    } else {
      updatedCash = existing.cash
    }

    // ISA: full replace (manage modal) takes priority over per-id value updates (monthly modal)
    let updatedIsa
    if (body.isaHoldings) {
      updatedIsa = { holdings: body.isaHoldings }
    } else if (body.isaValues) {
      updatedIsa = {
        holdings: existing.isa.holdings.map((h) => ({
          ...h,
          units: unitsFor(h),
          value: numberOr(body.isaValues[h.id], h.value),
        })),
      }
    } else {
      updatedIsa = existing.isa
    }

    // Pension: full replace (manage modal) takes priority over per-id value updates (monthly modal)
    let updatedPension
    if (body.pensionHoldings) {
      updatedPension = { ...existing.pension, holdings: body.pensionHoldings }
    } else if (body.pensionValues) {
      updatedPension = {
        ...existing.pension,
        holdings: existing.pension.holdings.map((h) => ({
          ...h,
          units: unitsFor(h),
          value: numberOr(body.pensionValues[h.id], h.value),
        })),
      }
    } else {
      updatedPension = existing.pension
    }

    // Property: full replace (manage modal) takes priority over per-field updates (monthly modal)
    let updatedProperty
    if (body.propertyResidence) {
      updatedProperty = { primaryResidence: body.propertyResidence }
    } else {
      updatedProperty = {
        primaryResidence: {
          ...withPropertyValue(
            existing.property.primaryResidence,
            numberOr(body.propertyValue, existing.property.primaryResidence.estimatedValue),
            body.propertyValueMonth
          ),
          mortgageBalance: numberOr(body.mortgageBalance, existing.property.primaryResidence.mortgageBalance),
        },
      }
    }

    // Liabilities: full replace (manage modal) takes priority over per-field updates (monthly modal)
    let updatedLiabilities
    if (body.mortgageData) {
      updatedLiabilities = { mortgage: body.mortgageData }
    } else {
      updatedLiabilities = {
        mortgage: {
          ...existing.liabilities.mortgage,
          balance: numberOr(body.mortgageBalance, existing.liabilities.mortgage.balance),
        },
      }
    }

    const updated = {
      ...existing,
      lastUpdated: localDate(now),
      cash: updatedCash,
      isa: updatedIsa,
      property: updatedProperty,
      pension: updatedPension,
      liabilities: updatedLiabilities,
      ...(body.allowances && { allowances }),
    }

    // Only the monthly update sends per-id values; the manage modals send full
    // replacements and don't add to the history. Read the history before writing
    // anything, so that an unreadable file fails the save instead of half-saving.
    const isMonthlyUpdate = Boolean(body.cashValues || body.isaValues || body.pensionValues)
    const today = localDate(now)
    const history = isMonthlyUpdate
      ? mergeHistory(readHistory(), [{ ...buildSnapshot(updated, today.slice(0, 7)), recordedOn: today }])
      : null

    fs.writeFileSync(dataPath, JSON.stringify(updated, null, 2))
    if (history) writeHistory(history)
    // The update is saved by now. A failed backup is recorded and shown, never thrown.
    if (isMonthlyUpdate) await runBackup({ now })
    return NextResponse.json(updated)
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update wealth data' }, { status: 500 })
  }
}
