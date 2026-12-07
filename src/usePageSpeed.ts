// SPD-36: the page and Git storage measurements of this computer for the tables — re-read after every measurement
// saved here (subscribePageSpeed) and after a change made in another tab (the storage event).
import { useSyncExternalStore } from 'react'
import { pageSpeedKey, readPageSpeed, subscribePageSpeed, type PageSpeedStore } from './pageSpeed'

function subscribe(listener: () => void) {
  const stop = subscribePageSpeed(listener)
  const onStorage = (event: StorageEvent) => { if (event.key === pageSpeedKey || event.key === null) listener() }
  window.addEventListener('storage', onStorage)
  return () => { stop(); window.removeEventListener('storage', onStorage) }
}
// The same object while nothing changed.
export function usePageSpeed(): PageSpeedStore { return useSyncExternalStore(subscribe, () => readPageSpeed()) }
