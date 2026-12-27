import { NextResponse } from 'next/server'
import { readPriceIndex } from '@/lib/onsPrices'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return NextResponse.json(await readPriceIndex(new Date()))
  } catch (error) {
    console.error('[Inflation] ONS error:', error.message)
    return NextResponse.json({ error: 'The ONS price index could not be loaded.' }, { status: 502 })
  }
}
