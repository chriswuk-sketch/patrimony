import { NextResponse } from 'next/server'
import { fetchHpiSeries } from '@/lib/landRegistry'

export async function GET(request) {
  const { searchParams } = new URL(request.url)
  const laName       = searchParams.get('la')
  const propertyType = searchParams.get('type')

  if (!laName) {
    return NextResponse.json({ error: 'Missing la parameter' }, { status: 400 })
  }

  try {
    const { data, usedFallback } = await fetchHpiSeries(laName, propertyType)

    if (data.length === 0) {
      return NextResponse.json(
        { error: `No HPI data found for "${laName}". Try a different local authority.` },
        { status: 404 }
      )
    }

    return NextResponse.json({ data, usedFallback })
  } catch (err) {
    if (err.name === 'AbortError') {
      return NextResponse.json(
        { error: 'The Land Registry HPI service timed out. Please try again.' },
        { status: 504 }
      )
    }
    console.error('[HPI] SPARQL error:', err.message)
    return NextResponse.json(
      { error: 'Failed to fetch HPI data. The Land Registry service may be unavailable.' },
      { status: 502 }
    )
  }
}
