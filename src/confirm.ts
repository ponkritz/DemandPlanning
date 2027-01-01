// UI-84: the app's own confirmation pop-up instead of the browser's own confirm box. askConfirm() puts the question in a
// queue and returns a promise: true only when the person clicks the action, false on Cancel, × or Escape (a click beside
// it does nothing, UI-19). ConfirmHost (src/components/ui.tsx), mounted once in App, shows the first question of the queue
// as a Modal. Plain TypeScript without React, so that modules such as gitStorage.ts and closeChain.ts can ask too.
export interface ConfirmQuestion {
  /** AREA · CONTEXT in ALL CAPS. */
  eyebrow: string
  /** Sentence case, the question itself, e.g. "Remove the server?" */
  title: string
  /** What will happen; a blank line starts a new paragraph. */
  body: string
  /** The main action: a verb with its object, e.g. "Remove server". */
  action: string
  /** A removal or another change that cannot be undone: the action is a danger-button. */
  danger?: boolean
  /** A second action that cannot be undone, between Cancel and the main action (askChoice). */
  other?: string
}
export interface PendingConfirm extends ConfirmQuestion { id: number; answer: (yes: boolean | 'other') => void }

let queue: PendingConfirm[] = []
let asked = 0
const listeners = new Set<(first: PendingConfirm | null) => void>()
const tell = () => { for (const listener of listeners) listener(queue[0] ?? null) }

export const askConfirm = async (question: ConfirmQuestion): Promise<boolean> => (await askChoice(question)) === true
// 'other': the person took the second action.
export function askChoice(question: ConfirmQuestion): Promise<boolean | 'other'> {
  return new Promise((resolve) => {
    const entry: PendingConfirm = { ...question, id: ++asked, answer: (yes) => { queue = queue.filter((item) => item !== entry); tell(); resolve(yes) } }
    queue = [...queue, entry]
    // No host on the screen (never in the app; a test without React): nothing is confirmed.
    if (!listeners.size) { entry.answer(false); return }
    tell()
  })
}

// For ConfirmHost: called with the question to show (null: none); returns the unsubscribe function.
export function watchConfirm(listener: (first: PendingConfirm | null) => void) {
  listeners.add(listener)
  listener(queue[0] ?? null)
  return () => { listeners.delete(listener) }
}

// The paragraphs of a body: split at blank lines; single line breaks stay inside a paragraph as separate lines.
export function confirmParagraphs(body: string) {
  return body.replace(/\r\n/g, '\n').split(/\n{2,}/).map((part) => part.trim()).filter(Boolean)
}
