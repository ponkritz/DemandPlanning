import { useState } from 'react'
import type { GitStorage } from '../useGitStorage'
import { HolidayCalendar } from './HolidayCalendar'
import { LeaveCalendarPanel, type LeaveCalendarProps } from './LeaveCalendarPanel'
import { Modal } from './ui'

export type CalendarKind = 'leave' | 'holidays'

// CAP-153: the Leave Calendar and the Holiday Calendar in a pop-up on Time Writing. Closing it asks first while leave days
// are not saved (CAP-152); what is typed on Time Writing behind it stays.
export function CalendarDialog({ kind, git, onClose, ...calendar }: Omit<LeaveCalendarProps, 'onDirty'> & { kind: CalendarKind; git: GitStorage; onClose: () => void }) {
  const [dirty, setDirty] = useState(false)
  return <Modal eyebrow="TIME WRITING" title={kind === 'leave' ? 'Leave Calendar' : 'Holiday Calendar'} wide={kind === 'leave'} full={kind === 'holidays'} form={false} dirty={kind === 'leave' ? dirty : undefined} onClose={onClose}>
    <div className="modal-scroll">{kind === 'leave' ? <LeaveCalendarPanel {...calendar} onDirty={setDirty} /> : <HolidayCalendar {...calendar} git={git} />}</div>
  </Modal>
}
