// UI-59: a link that opens the Tool Documentation page on a document and one of its sections (e.g. a fixed rule of Design
// defaults → its section of UI-STANDARDS). The link only asks: the app opens the page with openDocAt (HLP-06), through
// its leave guard, so Keep editing changes nothing.
export const openDocsEvent = 'demand-planning-open-docs'
export interface DocsTarget { file: string; section: string }
export const openDocs = (file: string, section = '') => window.dispatchEvent(new CustomEvent<DocsTarget>(openDocsEvent, { detail: { file, section } }))
