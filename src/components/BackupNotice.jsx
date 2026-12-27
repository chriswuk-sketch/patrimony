'use client'

import { useState } from 'react'
import { fmtBackupTime, postBackup } from './useBackup'

// Shown until backups are turned on, and after a backup that failed
export default function BackupNotice({ backup, onChange, onOpen }) {
  const [busy, setBusy] = useState(false)
  const failed = backup.last?.ok === false
  if (backup.folder && !failed) return null

  const retry = async () => {
    setBusy(true)
    try {
      onChange(await postBackup({ action: 'run' }))
    } catch (err) {
      console.error('Backup failed:', err)
    }
    setBusy(false)
  }

  const button = 'text-xs text-text-primary border border-white/20 hover:border-gold/60 rounded-lg px-4 py-2 disabled:opacity-50'

  return (
    <div
      role={failed ? 'alert' : undefined}
      className={`mb-6 rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${
        failed ? 'bg-red-500/5 border-red-500/30' : 'bg-amber-500/5 border-amber-500/20'
      }`}
    >
      <div className="text-sm">
        <p className="text-text-primary">
          {failed ? 'The last backup failed. Your figures are saved on this computer.' : 'Your figures exist only on this computer.'}
        </p>
        <p className="text-text-muted text-xs mt-1">
          {failed
            ? `${backup.last.error} Last good backup: ${backup.lastSuccess ? fmtBackupTime(backup.lastSuccess) : 'none yet'}.`
            : 'Save a dated copy to your Google Drive after each monthly update.'}
        </p>
      </div>
      <div className="flex gap-3">
        {failed && (
          <button type="button" disabled={busy} onClick={retry} className={button}>
            {busy ? 'Trying…' : 'Try again'}
          </button>
        )}
        <button type="button" onClick={onOpen} className={button}>
          {failed ? 'Backup settings' : 'Set up backups'}
        </button>
      </div>
    </div>
  )
}
