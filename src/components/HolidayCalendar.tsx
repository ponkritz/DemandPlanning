import { HolidayCalendarPanel } from './HolidayCalendarPanel'
import { auditActor } from '../auditActor'
import { recordJob } from '../backgroundJobs'
import { normalizeCapacitySettings } from '../capacity'
import { mergeDays, type CalendarDay } from '../holidayCalendar'
import { saveBlocked } from '../peopleLog'
import type { Access } from '../useAccess'
import type { AzureWorkspace } from '../useAzureWorkspace'
import type { GitStorage } from '../useGitStorage'
import type { PageProps } from '../pages/types'

// CAP-140…CAP-142: the Holiday Calendar, in a pop-up on Time Writing and in Admin → Capacity & time; changed with its own right (holidays.edit) and
// saved to Git at once, as its own commit, merged by day with what others saved meanwhile.
export function HolidayCalendar({ store, month, azure, git, access }: { store: PageProps['store']; month: string; azure: AzureWorkspace; git: GitStorage; access: Access }) {
  const settings = normalizeCapacitySettings(store.state.capacitySettings)
  const blocked = (access.can('holidays.edit') ? '' : 'You can look, not change: changing the calendar needs “Holiday Calendar: add, change, remove and upload days” (Role rights).')
    || saveBlocked({ connected: git.connected, isSample: git.isSample || azure.isSample, readOnly: git.readOnly, viewingAs: Boolean(access.viewingAs), rolesLoaded: access.loaded && !access.error && Boolean(access.policy), planningMode: git.planningMode }, true)
  async function save(days: CalendarDay[], detail: string) {
    if (blocked) throw new Error(blocked)
    const base = git.loadedCalendar()
    await git.savePeople({ message: `Holiday Calendar: ${detail}`, capacity: (theirs) => ({ holidayCalendar: mergeDays(base, days, theirs.holidayCalendar ?? []) }) }, ['holidayCalendar'])
    store.update((draft) => { draft.audits.unshift({ id: crypto.randomUUID(), timestamp: new Date().toISOString(), actor: auditActor(), action: 'Update', entity: 'CapacitySettings', entityId: 'holiday-calendar', detail: detail.slice(0, 2000) }); return draft })
    recordJob('holiday-calendar', 'Holiday Calendar', { text: `${detail}. Saved to Git for everyone.` })
  }
  return <HolidayCalendarPanel settings={settings} month={month} azure={azure} blocked={blocked} onSave={save} />
}
