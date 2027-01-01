// BRD-43, CON-275: the guide of a reminder — up to 20 steps, each a text and a picture. A picture is a file of its own in
// windchill-guide/ of the Git data repository, named after its content. Pure: no DOM, Git or network.
export const maxSteps = 20, maxStepText = 500
export interface GuideStep { text: string; picture?: string }
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
export const isPictureName = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{32}\.jpg$/.test(value)
// The name is the picture's SHA-256, so the same picture is stored once and a name never changes its picture.
export const pictureName = async (bytes: Uint8Array) => `${[...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>))].map((byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 32)}.jpg`
export const cleanSteps = (value: unknown): GuideStep[] => (Array.isArray(value) ? value : []).map((item): GuideStep => { const row = record(item); return { text: typeof row.text === 'string' ? row.text.trim().slice(0, maxStepText) : '', ...(isPictureName(row.picture) ? { picture: row.picture } : {}) } }).filter((row) => row.text || row.picture).slice(0, maxSteps)
export const stepPictures = (guides: Iterable<readonly GuideStep[] | undefined>) => new Set([...guides].flatMap((steps) => (steps ?? []).flatMap((step) => step.picture ? [step.picture] : [])))
