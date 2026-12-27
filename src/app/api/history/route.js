import { NextResponse } from 'next/server'
import { readHistory, mergeHistory, writeHistory } from '@/lib/history'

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
    const incoming = body.history ?? []
    const mode = body.mode ?? 'merge'

    // Merge: existing entries are overwritten by incoming if same month label
    const entries = mode === 'replace' ? incoming : mergeHistory(readHistory(), incoming)
    return NextResponse.json(writeHistory(entries))
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update history' }, { status: 500 })
  }
}
