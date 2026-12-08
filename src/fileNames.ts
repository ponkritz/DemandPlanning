// NFR-08: names of shared files in Git and other small constants, kept apart from the large modules they belong to, so
// that the main script can use them without loading those modules (each module re-exports its own).
export const packTemplateFile = 'monthly-pack-template.pptx'
export const piFormFile = 'pi-review-form.json'
export const windchillAnalysisFolder = 'windchill-analysis'
export const dashboardFolder = 'dashboards'
export const dashboardPath = (id: string) => `${dashboardFolder}/${id}.json`
