import { createContext, type ReactNode } from 'react'

// PUB-01: the Publish interactive HTML… button of the report page in use, set by App (null on every other page). Page draws
// it in its page actions, before the page's own actions and its ⚙ (UI-STANDARDS §1, §6); a page drawn inside another (a
// tab, an embedded page) gets null, so the button is drawn once.
export const PublishButtonContext = createContext<ReactNode>(null)
// PUB-19: the warning of a failed scheduled publish of the report page in use, set by App; Page draws it under its
// toolbar (UI-STANDARDS §8), once, as the button.
export const PublishNoticeContext = createContext<ReactNode>(null)
