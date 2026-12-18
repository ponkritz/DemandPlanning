import { createContext, useContext, useEffect, useState } from 'react'
import { emptyAppLocation, parseAppLocation, type AppLocation } from './appLocation'

// MOV-01: where the app now lives, read from Git when the app has Git storage (and again when the storage changes); empty
// (nothing moved: the built-in links) until then, without Git storage, or when the file is missing or not usable.
export const AppLocationContext = createContext<{ location: AppLocation; setLocation: (next: AppLocation) => void }>({ location: emptyAppLocation(), setLocation: () => undefined })
export const useAppLocationValue = () => useContext(AppLocationContext).location
export const useAppLocationContext = () => useContext(AppLocationContext)
export function useAppLocation(read: (() => Promise<{ text: string | null }>) | null, scope: string): [AppLocation, (next: AppLocation) => void] {
  const [location, setLocation] = useState<AppLocation>(emptyAppLocation)
  useEffect(() => {
    if (!read) { setLocation(emptyAppLocation()); return }
    let live = true
    read().then((file) => { if (live) setLocation(file.text == null ? emptyAppLocation() : parseAppLocation(file.text)) }, () => { if (live) setLocation(emptyAppLocation()) })
    return () => { live = false }
  }, [read, scope])
  // MOV-05: in the desktop app, a new repository asks once per start to become this computer's update source (the
  // desktop app confirms it in its own dialog; "Not now" asks again at the next start).
  useEffect(() => {
    const updater = (window as { desktopUpdate?: { source?: () => Promise<string>; setSource?: (repo: string) => Promise<unknown> } }).desktopUpdate
    if (!location.repo || !updater?.source || !updater.setSource) return
    let live = true
    void updater.source().then((current) => { if (live && current !== location.repo) void updater.setSource!(location.repo).catch(() => undefined) }, () => undefined)
    return () => { live = false }
  }, [location.repo])
  return [location, setLocation]
}
