import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { readHistory, mergeHistory, writeHistory, backUpHistory } from '@/lib/history'
import { settleShares, withShares } from '@/lib/historyShare'

const readWealth = () =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'wealth.json'), 'utf8'))

// What the app shows: every month with only your share of the home. The file keeps the
// figures as they were saved or imported.
const shown = (entries) => NextResponse.json({ history: withShares(entries, readWealth()) })

export async function GET() {
  try {
    return shown(readHistory())
  } catch (error) {
    return NextResponse.json({ error: 'Failed to read history data' }, { status: 500 })
  }
}

export async function POST(request) {
  try {
    const body = await request.json()

    // Answers whether the months that could not be worked out count the whole home ('apply')
    // or only your share ('keep')
    if (body.settleShares === 'apply' || body.settleShares === 'keep') {
      const settled = settleShares(readHistory(), readWealth(), body.settleShares)
      backUpHistory(new Date())
      return shown(writeHistory(settled).history)
    }

    const incoming = body.history ?? []
    const mode = body.mode ?? 'merge'

    // Merge: existing entries are overwritten by incoming if same month label
    const entries = mode === 'replace' ? incoming : mergeHistory(readHistory(), incoming)
    return shown(writeHistory(entries).history)
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update history' }, { status: 500 })
  }
}
