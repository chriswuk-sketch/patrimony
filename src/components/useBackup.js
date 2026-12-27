import { useCallback, useEffect, useState } from 'react'

export const fmtBackupTime = (iso) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

export async function postBackup(body) {
  const res = await fetch('/api/backup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error)
  return data
}

// null until the status has loaded
export function useBackup() {
  const [backup, setBackup] = useState(null)
  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/backup')
      if (!res.ok) throw new Error('Backup request failed')
      setBackup(await res.json())
    } catch (err) {
      console.error('Failed to load the backup status:', err)
    }
  }, [])
  useEffect(() => { refresh() }, [refresh])
  return { backup, setBackup, refresh }
}
