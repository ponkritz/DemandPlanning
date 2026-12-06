// SPD-08: the connection-speed records of this computer for a table — re-read after every measurement or override
// saved here (subscribeSpeed) and after a change made in another tab (the storage event).
import { useSyncExternalStore } from 'react'
import { connectionSpeedKey, readSpeedStore, subscribeSpeed, type SpeedStore } from './connectionSpeed'

function subscribe(listener: () => void) {
  const stop = subscribeSpeed(listener)
  const onStorage = (event: StorageEvent) => { if (event.key === connectionSpeedKey || event.key === null) listener() }
  window.addEventListener('storage', onStorage)
  return () => { stop(); window.removeEventListener('storage', onStorage) }
}
// The records keyed by connection ID; the same object while nothing changed.
export function useConnectionSpeed(): SpeedStore { return useSyncExternalStore(subscribe, () => readSpeedStore()) }
