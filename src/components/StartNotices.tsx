import { useState, type ComponentProps } from 'react'
import { ActualsNotice, type ActualsReminder } from './ActualsNotice'
import { BroadcastBanner } from './BroadcastBanner'
import { WindchillReminder } from './WindchillReminder'

// The notices at the top of every page, loaded on demand in one file (NFR-08): the broadcasts, the Windchill
// reminder and last month's actuals (ACT-57).
// onShown: one of their start pop-ups is open.
export function StartNotices({ onShown, reminder, actuals, ...banner }: ComponentProps<typeof BroadcastBanner> & { actuals?: ActualsReminder; onShown: (open: boolean) => void; reminder: Omit<ComponentProps<typeof WindchillReminder>, 'waiting' | 'onShown' | 'git'> & Pick<ComponentProps<typeof WindchillReminder>, 'git'> }) {
  const [task, setTask] = useState(false)
  const [upload, setUpload] = useState(false)
  return <><BroadcastBanner {...banner} onShown={(open) => { setTask(open); onShown(open || upload) }} /><WindchillReminder {...reminder} waiting={banner.waiting || task} onShown={(open) => { setUpload(open); onShown(open || task) }} />{actuals && <ActualsNotice {...actuals} />}</>
}
