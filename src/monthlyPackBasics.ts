// NFR-08: the Monthly pack's file names and defaults, which the app needs at start; the reader, the writer and the
// slides load with monthlyPack.ts at the first use.
import type { MonthlyPackNotes, MonthlyPackSetup } from './monthlyPack.ts'
export const monthlyPackSetupFile = 'monthly-pack-setup.json'
export const monthlyPackNotesPath = (month: string) => `monthly-pack/${month}.json`
export const emptyNotes = (month: string): MonthlyPackNotes => ({ schema: 1, month, text: {}, kpiValues: {} })
export const defaultPackSetup: MonthlyPackSetup = {
  schema: 1,
  lines: [
    { id: 'serviceability', label: 'Serviceability', streams: ['S&S IT'], epicIds: [] },
    { id: 'dp', label: 'Digital Platform', streams: ['DP'], epicIds: [] },
    { id: 'cp', label: 'Clinical Platform', streams: ['CP'], epicIds: [] },
    { id: 'iocc', label: 'Interoperability', streams: ['IOCC'], epicIds: [] },
    { id: 'ppu', label: 'PPU', streams: [], epicIds: [] },
    // CMR-12: the line is labelled with the stream's shown name; the stream key stays "Content" (CMR-02).
    { id: 'content', label: 'Content / Model Releases', streams: ['Content'], epicIds: [] },
    { id: 'tools', label: 'Tool validation', streams: ['Tool Validations'], epicIds: [] },
  ],
  kpis: [
    { id: 'util', label: 'Utilization (YTD)', metric: 'utilization-ytd' },
    { id: 'teds', label: 'TEDs Compliance', metric: 'manual' },
    { id: 'ai-prod', label: 'AI-augmented productivity (YTD)', metric: 'manual' },
    { id: 'ai-comp', label: 'AI-competence plan execution (YTD)', metric: 'manual' },
    { id: 'certs', label: 'Maintain active certifications', metric: 'manual' },
    { id: 'capa', label: 'Overall CAPA Health', metric: 'manual' },
  ],
}
