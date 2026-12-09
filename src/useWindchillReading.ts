import { useMemo, useState, useSyncExternalStore } from 'react'
import { windchillReleases, type ReleaseSource } from './windchillReleases'
import { setWindchillLocationChoice, subscribeStreams, windchillLocationChoice, windchillOptionsForView } from './streams'
import type { WindchillLogic } from './windchillViews'

// The reading of an export's releases: Read from (Automatic, Location, Document name), the name and Location columns,
// and the releases read with them. Held by the Windchill page (WindchillPage), so that its counts (QV-64) count the
// releases its Releases table (WindchillReleasesPanel) lists.
export function useWindchillReading(view: { id: string; name: string; logic?: WindchillLogic; projectLevel?: number }, rows: Record<string, unknown>[], columns: string[]) {
  const [source, setSource] = useState<ReleaseSource | 'auto'>('auto')
  const [nameColumn, setNameColumn] = useState('')
  // CMR-18: the Location column chosen here is kept for the session by view (streams.ts), so that Content / Model
  // Releases reads S&S IT's export with the same column.
  const locationColumn = useSyncExternalStore(subscribeStreams, () => windchillLocationChoice(view.id))
  const setLocationColumn = (column: string) => setWindchillLocationChoice(view.id, column)
  // CMR-11: the S&S IT export without the rows counted for Content / Model Releases (the folder filter, read anew when it changes).
  const options = windchillOptionsForView(view), filterKey = JSON.stringify(options.excludeModels ?? null)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const result = useMemo(() => windchillReleases(rows, columns, { source, nameColumn: nameColumn || undefined, locationColumn: locationColumn || undefined, ...options }), [rows, columns, source, nameColumn, locationColumn, view, filterKey])
  return { source, setSource, nameColumn, setNameColumn, locationColumn, setLocationColumn, result }
}
export type WindchillReading = ReturnType<typeof useWindchillReading>

