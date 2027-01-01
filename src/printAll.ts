import { createContext } from 'react'

// OND-70: true inside the print view (Export PDF) — a table draws every row, without its "Show all" button.
export const PrintAllContext = createContext(false)
