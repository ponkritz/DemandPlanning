// CON-270 (GIT-22): who an entry of the changes (AuditEvent.actor) names: the signed-in person's work email, else their Azure DevOps
// name. App.tsx sets it with the commit saver. 'u-owner' stands in the synthetic seed data only.
export const unknownActor = 'Unknown (no work email)'
let actor = ''
export function setAuditActor(person: { email?: string; name?: string }) { actor = person.email?.trim().toLowerCase() || person.name?.trim() || '' }
export const auditActor = () => actor || unknownActor
