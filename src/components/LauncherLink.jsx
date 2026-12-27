'use client'

import { useEffect } from 'react'

// Tells the desktop launcher when this page opens and closes, so that it stops the app
// only once the window has really closed.
export default function LauncherLink({ port }) {
  useEffect(() => {
    const id = crypto.randomUUID()
    const send = (event) => navigator.sendBeacon(`http://127.0.0.1:${port}/${event}/${id}`)
    const onShow = () => send('open')
    const onHide = () => send('close')

    onShow()
    window.addEventListener('pageshow', onShow)
    window.addEventListener('pagehide', onHide)
    return () => {
      onHide()
      window.removeEventListener('pageshow', onShow)
      window.removeEventListener('pagehide', onHide)
    }
  }, [port])

  return null
}
