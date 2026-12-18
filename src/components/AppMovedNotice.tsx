import { useState } from 'react'
import { hasMoved } from '../appLocation'
import { useAppLocationValue } from '../useAppLocation'
import { Notice } from './ui'

// MOV-03: "This app has moved to …" at the top of every page of a copy that runs somewhere else than the new address
// (an old web address, the desktop app), with the link (a new tab, without this app's address). Not saved away: × hides
// it until the app is opened again.
export function AppMovedNotice() {
  const location = useAppLocationValue()
  const [hidden, setHidden] = useState(false)
  if (hidden || !hasMoved(location, window.location.href)) return null
  return <Notice tone="warning" className="app-moved-notice"><span>This app has moved to <a href={location.webUrl} target="_blank" rel="noopener noreferrer">{location.webUrl}</a>. Use the new address from now on{location.by ? ` (set by ${location.by})` : ''}.</span> <button type="button" className="icon-button" aria-label="Hide until the app is opened again" onClick={() => setHidden(true)}>✕</button></Notice>
}
