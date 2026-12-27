'use client'

import { useEffect, useState } from 'react'
import { fmtBackupTime, postBackup } from './useBackup'

const secondaryButton =
  'text-xs text-text-primary border border-white/20 hover:border-gold/60 rounded-lg px-4 py-2 disabled:opacity-50'
const primaryButton =
  'text-xs font-semibold bg-gold text-bg-dark hover:bg-gold-light rounded-lg px-4 py-2 disabled:opacity-50'

export default function BackupModal({ backup, onChange, onClose }) {
  const [folder, setFolder] = useState(backup.folder ?? backup.suggestions[0] ?? '')
  const [changing, setChanging] = useState(!backup.folder)
  const [chosen, setChosen] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy, onClose])

  const send = async (body) => {
    setBusy(true)
    setError('')
    try {
      const updated = await postBackup(body)
      if (body.action === 'restore') {
        window.location.reload()
        return
      }
      onChange(updated)
      setChanging(!updated.folder)
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  const file = chosen || backup.backups[0]?.file || ''
  const chosenBackup = backup.backups.find((b) => b.file === file)

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop"
      onClick={(e) => e.target === e.currentTarget && !busy && onClose()}
    >
      <div
        role="dialog"
        aria-label="Backups"
        className="bg-card-dark border border-card-border rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col"
      >
        <div className="flex items-center justify-between p-5 border-b border-white/5">
          <h2 className="font-playfair text-xl text-text-primary">Backups</h2>
          <button
            type="button"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
            className="text-text-muted hover:text-text-primary transition-colors w-8 h-8 flex items-center justify-center rounded-lg hover:bg-white/5"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-6">
          {changing ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault()
                send({ action: 'setFolder', folder })
              }}
            >
              <label className="label" htmlFor="backup-folder">Google Drive folder</label>
              <input
                id="backup-folder"
                className="input-field"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
                placeholder="G:\My Drive"
                required
              />
              <p className="text-text-muted text-xs">
                {backup.suggestions.length > 0
                  ? 'This is the Google Drive folder found on this computer.'
                  : !backup.folder && (
                    <>
                      No Google Drive folder was found on this computer. Install{' '}
                      <a
                        className="text-gold underline"
                        href="https://www.google.com/drive/download/"
                        target="_blank"
                        rel="noreferrer"
                      >
                        Google Drive for desktop
                      </a>{' '}
                      and sign in, then open this window again.
                    </>
                  )}{' '}
                Copies go into a folder called Patrimony backups inside it. They are not encrypted, so anyone with
                access to that Google account can read them.
              </p>
              <div className="flex gap-3">
                <button type="submit" disabled={busy} className={primaryButton}>
                  {busy ? 'Checking…' : backup.folder ? 'Use this folder' : 'Turn on backups'}
                </button>
                {backup.folder && (
                  <button type="button" disabled={busy} onClick={() => setChanging(false)} className={secondaryButton}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-text-primary text-sm break-words">
                A dated copy goes to <span className="text-gold">{backup.folder}</span> after each monthly update.
              </p>
              <p className="text-text-muted text-xs">
                Last backup: {backup.lastSuccess ? fmtBackupTime(backup.lastSuccess) : 'none yet'}
              </p>
              {backup.last?.ok === false && <p className="text-red-400 text-xs">{backup.last.error}</p>}
              <div className="flex flex-wrap gap-3">
                <button type="button" disabled={busy} onClick={() => send({ action: 'run' })} className={primaryButton}>
                  Back up now
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setFolder(backup.folder)
                    setChanging(true)
                  }}
                  className={secondaryButton}
                >
                  Change folder
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => send({ action: 'setFolder', folder: '' })}
                  className={secondaryButton}
                >
                  Turn off
                </button>
              </div>
            </div>
          )}

          {!changing && backup.backups.length > 0 && (
            <div className="space-y-3 border-t border-white/5 pt-5">
              <label className="label" htmlFor="backup-file">Restore a backup</label>
              <select
                id="backup-file"
                className="input-field"
                value={file}
                disabled={busy}
                onChange={(e) => {
                  setChosen(e.target.value)
                  setConfirming(false)
                }}
              >
                {backup.backups.map((b) => (
                  <option key={b.file} value={b.file}>{fmtBackupTime(b.savedAt)}</option>
                ))}
              </select>
              {confirming ? (
                <div className="space-y-3" role="alert">
                  <p className="text-text-primary text-sm">
                    Replace all current figures and history with the backup from {fmtBackupTime(chosenBackup.savedAt)}?
                    The current ones are copied to the data folder first.
                  </p>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => send({ action: 'restore', file })}
                      className="text-xs text-red-400 border border-red-500/40 rounded-lg px-4 py-2 disabled:opacity-50"
                    >
                      {busy ? 'Restoring…' : 'Replace'}
                    </button>
                    <button type="button" disabled={busy} onClick={() => setConfirming(false)} className={secondaryButton}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button type="button" disabled={busy} onClick={() => setConfirming(true)} className={secondaryButton}>
                  Restore
                </button>
              )}
            </div>
          )}

          {error && <p className="text-red-400 text-xs" role="alert">{error}</p>}
        </div>
      </div>
    </div>
  )
}
