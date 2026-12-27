import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { readHistory, mergeHistory, writeHistory, backUpHistory } from '@/lib/history'
import { settleShares } from '@/lib/historyShare'

export async function GET() {
  try {
    return NextResponse.json({ history: readHistory() })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to read history data' }, { status: 500 })
  }
}

export async function POST(request) {
  try {
    const body = await request.json()

    // Answers whether months without a share count the whole home ('apply') or not ('keep')
    if (body.settleShares === 'apply' || body.settleShares === 'keep') {
      const wealth = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'data', 'wealth.json'), 'utf8'))
      const settled = settleShares(readHistory(), wealth.property.primaryResidence, body.settleShares)
      backUpHistory(new Date())
      return NextResponse.json(writeHistory(settled))
    }

    const incoming = body.history ?? []
    const mode = body.mode ?? 'merge'

    // Merge: existing entries are overwritten by incoming if same month label
    const entries = mode === 'replace' ? incoming : mergeHistory(readHistory(), incoming)
    return NextResponse.json(writeHistory(entries))
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update history' }, { status: 500 })
  }
}
