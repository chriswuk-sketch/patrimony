import { NextResponse } from 'next/server'
import fs from 'fs'
import path from 'path'
import { BackupError, backupStatus, defaultDataDir, restoreBackup, runBackup, setFolder } from '@/lib/backup'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    return NextResponse.json(await backupStatus())
  } catch (error) {
    return NextResponse.json({ error: 'Failed to read the backup settings' }, { status: 500 })
  }
}

export async function POST(request) {
  // Without this, any website open in the browser could post here and point the backups
  // at a folder of its choice. Browsers don't let other sites send this content type.
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return NextResponse.json({ error: 'Expected JSON' }, { status: 415 })
  }
  try {
    const body = await request.json()
    if (body.action === 'setFolder') {
      await setFolder(body.folder)
      // On a new computer there is nothing to back up yet, only something to restore
      if (fs.existsSync(path.join(defaultDataDir(), 'wealth.json'))) await runBackup()
    } else if (body.action === 'run') {
      await runBackup()
    } else if (body.action === 'restore') {
      await restoreBackup(String(body.file))
    } else {
      return NextResponse.json({ error: 'Unknown action' }, { status: 400 })
    }
    return NextResponse.json(await backupStatus())
  } catch (error) {
    if (error instanceof BackupError) return NextResponse.json({ error: error.message }, { status: 400 })
    console.error('Backup request failed:', error)
    return NextResponse.json({ error: 'Something went wrong. Please try again.' }, { status: 500 })
  }
}
