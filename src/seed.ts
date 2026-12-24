import type { AppState } from './domain'

export const seedState: AppState = {
  schemaVersion: 1,
  periods: [
    { month: '2026-10', planningDeadline: '2026-09-30T23:59:59.000Z', actualsDeadline: '2026-11-05T23:59:59.000Z', planningLocked: true, actualsLocked: false, updatedAt: '2026-10-01T08:00:00.000Z', updatedBy: 'u-owner' },
  ],
  audits: [],
}
