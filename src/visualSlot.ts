import { createContext, type ReactNode } from 'react'

// CAP-127: the title and the ⋯ menu a visual gives the first panel inside it (Panel in ui.tsx takes them and passes none on).
export interface VisualSlot { title?: string; menu?: ReactNode }
export const VisualSlotContext = createContext<VisualSlot | null>(null)
