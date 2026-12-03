import { createContext, useContext, type ReactNode } from 'react'

// SET-46…SET-53: the ⚙ buttons of the page in use, set by App.
// page: the ⚙ "Settings for <page>" (null for people who may change none of the page's settings, and on pages without
// settings); a page puts it last in its page actions (UI-STANDARDS §6).
// item(key, { stream }): the item ⚙ "Change <setting>" of a tile / panel / figure of the page — key is the item's name in
// pageSettings.ts itemSettings for this page; null when the page has no such item or the person may not change its
// setting (SET-53). stream, month: the stream of a row and the month it shows (Pulse Check's Releases), named in the ⚙
// and fixed in its editor.
export interface SettingsGears { page: ReactNode; item: (key: string, options?: { stream?: string; month?: string }) => ReactNode }
export const SettingsGearContext = createContext<SettingsGears>({ page: null, item: () => null })
export const usePageSettingsGear = () => useContext(SettingsGearContext).page
export const useSettingGear = () => useContext(SettingsGearContext).item
