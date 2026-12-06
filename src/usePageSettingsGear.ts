import { createContext, useContext, type ReactNode } from 'react'

// SET-46…SET-53: the ⚙ buttons of the page in use, set by App — page: the page ⚙ "Settings for <page>"; item(key, { stream,
// month }): the item ⚙ "Change <setting>" (key: pageSettings.ts itemSettings). Each is null when the person may not use it.
export interface SettingsGears { page: ReactNode; item: (key: string, options?: { stream?: string; month?: string }) => ReactNode }
export const SettingsGearContext = createContext<SettingsGears>({ page: null, item: () => null })
export const usePageSettingsGear = () => useContext(SettingsGearContext).page
export const useSettingGear = () => useContext(SettingsGearContext).item
