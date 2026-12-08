// NFR-08: what the app shell uses of the dashboards (the copy kept in this browser, the reader, the hours data set),
// loaded together after the first screen.
export { cached as cachedDashboard } from './useDashboardPage.ts'
export { pageOfSource, parseDashboard } from './dashboardPages.ts'
export { hoursFor, hoursLinesCached } from './dashboardHours.ts'
