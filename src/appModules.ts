import { lazy } from 'react'
import type { Page } from './pages/registry'

// The app shell's on-demand code (split from App.tsx, no change in behaviour): every page, pop-up and module below is
// its own chunk, loaded when first used (NFR-08).
// Pages load on demand (their own chunk), so the first download is the shell and the start page only; the
// Documentation page brings the bundled documents with it.
// Dialogs open on a click (or once at the first start), so their code loads when first shown.
export const MenuCustomizer = lazy(() => import('./components/PersonalLayout').then((module) => ({ default: module.MenuCustomizer })))
export const PublishPageButton = lazy(() => import('./components/PublishPageButton').then((module) => ({ default: module.PublishPageButton })))
export const ReportScheduleNotice = lazy(() => import('./components/PublishPageButton').then((module) => ({ default: module.ReportScheduleNotice })))
export const GuidedTour = lazy(() => import('./components/GuidedTour').then((module) => ({ default: module.GuidedTour })))
// RSK-01…RSK-11: the project risks (the monthly question and the Record risk pop-up), loaded on demand (NFR-08).
// BRD-06: the broadcasts banner of the shell, loaded on demand (NFR-08).
export const BroadcastBanner = lazy(() => import('./components/BroadcastBanner').then((module) => ({ default: module.BroadcastBanner })))
export const RiskCenter = lazy(() => import('./components/RiskCenter').then((module) => ({ default: module.RiskCenter })))
// PIR-214, PIR-215: the PI review reminder, loaded on demand (NFR-08).
export const PiReviewReminder = lazy(() => import('./components/PiReviewReminder').then((module) => ({ default: module.PiReviewReminder })))
// PIR-230…PIR-233: the Scrum Master completion pop-up, loaded on demand (NFR-08).
export const PiReviewCompletion = lazy(() => import('./components/PiReviewCompletion').then((module) => ({ default: module.PiReviewCompletion })))
export const PiReviewMove = lazy(() => import('./components/PiReviewMove').then((module) => ({ default: module.PiReviewMove })))
// IMP-01, AII-01: the Record scope for improvement and Record AI initiative pop-ups, loaded when one is opened (NFR-08).
export const RecordCenter = lazy(() => import('./components/RecordCenter').then((module) => ({ default: module.RecordCenter })))
// REC-01, REC-09: the pages Risks, Improvements and AI Initiatives under Data Insights, loaded when first opened.
export const RecordsPage = lazy(() => import('./pages/RecordsPage').then((module) => ({ default: module.RecordsPage })))
// HLP-01…HLP-10: the Ask the app drawer and its index of the documents, loaded when it is first opened.
export const AskTheApp = lazy(() => import('./components/AskTheApp').then((module) => ({ default: module.AskTheApp })))
export const ViewAsDialog = lazy(() => import('./components/ViewAsDialog').then((module) => ({ default: module.ViewAsDialog })))
export const SettingsSearch = lazy(() => import('./components/SettingsSearch').then((module) => ({ default: module.SettingsSearch })))
export const SetupGuide = lazy(() => import('./components/SetupGuide').then((module) => ({ default: module.SetupGuide })))
export const AddPageDialog = lazy(() => import('./components/PageDialogs').then((module) => ({ default: module.AddPageDialog })))
export const SettingsDialog = lazy(() => import('./components/PageSettings').then((module) => ({ default: module.SettingsDialog })))
export const MyDashboardPage = lazy(() => import('./pages/MyDashboardPage').then((module) => ({ default: module.MyDashboardPage })))
export const DashboardPage = lazy(() => import('./pages/DashboardPage').then((module) => ({ default: module.DashboardPage })))
export const MyActivitiesPage = lazy(() => import('./pages/MyActivitiesPage').then((module) => ({ default: module.MyActivitiesPage })))
export const TeamCapacityPage = lazy(() => import('./pages/TeamCapacityPage').then((module) => ({ default: module.TeamCapacityPage })))
export const BaselinesPage = lazy(() => import('./pages/BaselinesPage').then((module) => ({ default: module.BaselinesPage })))
export const SnapshotsPage = lazy(() => import('./pages/SnapshotsPage').then((module) => ({ default: module.SnapshotsPage })))
export const AdminPage = lazy(() => import('./pages/AdminPage').then((module) => ({ default: module.AdminPage })))
export const DocsPage = lazy(() => import('./pages/DocsPage').then((module) => ({ default: module.DocsPage })))
export const BoardPage = lazy(() => import('./pages/BoardPage').then((module) => ({ default: module.BoardPage })))
export const BacklogHealthPage = lazy(() => import('./pages/BacklogHealthPage').then((module) => ({ default: module.BacklogHealthPage })))
export const PulseCheckPage = lazy(() => import('./pages/PulseCheckPage').then((module) => ({ default: module.PulseCheckPage })))
export const PiReviewPage = lazy(() => import('./pages/PiReviewPage').then((module) => ({ default: module.PiReviewPage })))
export const MyPiReviewPage = lazy(() => import('./pages/MyPiReviewPage').then((module) => ({ default: module.MyPiReviewPage })))
export const BritePage = lazy(() => import('./pages/BritePage').then((module) => ({ default: module.BritePage })))
export const KpiTrackerPage = lazy(() => import('./pages/KpiTrackerPage').then((module) => ({ default: module.KpiTrackerPage })))
export const OnDemandPage = lazy(() => import('./pages/OnDemandPage').then((module) => ({ default: module.OnDemandPage })))
// NAV-62: Home's Add-row pop-up of a page with a Home button, loaded with the click.
export const HomeAddRow = lazy(() => import('./pages/OnDemandPage').then((module) => ({ default: module.HomeAddRow })))
export const QueryTablePage = lazy(() => import('./pages/QueryTablePage').then((module) => ({ default: module.QueryTablePage })))
export const CustomDashboardPage = lazy(() => import('./pages/CustomDashboardPage').then((module) => ({ default: module.CustomDashboardPage })))
export const PiReviewSetupSection = lazy(() => import('./pages/PiReviewSetupPage').then((module) => ({ default: module.PiReviewSetupSection })))
export const PiGroupsSection = lazy(() => import('./pages/PiReviewSetupPage').then((module) => ({ default: module.PiGroupsSection })))
export const PagesMenuPage = lazy(() => import('./pages/PagesMenuPage').then((module) => ({ default: module.PagesMenuPage })))
export const MyWorkPage = lazy(() => import('./pages/MyWorkPage').then((module) => ({ default: module.MyWorkPage })))
export const WindchillPage = lazy(() => import('./components/WindchillViews').then((module) => ({ default: module.WindchillPage })))
export const WindchillExportImport = lazy(() => import('./components/WindchillViews').then((module) => ({ default: module.WindchillExportImport })))
export const SprintCheckPage = lazy(() => import('./pages/SprintCheckPage').then((module) => ({ default: module.SprintCheckPage })))

// NFR-08: modules of the app shell read after the first screen (useModule / loadModule).
export const dashboardSourcesModule = () => import('./dashboardSources')
export const querySourcesModule = () => import('./azureQuerySources')
export const dashboardAppCore = () => import('./dashboardAppCore')
export const settingSavesModule = () => import('./settingSaves')
// REC-01: the pages of the shared records.
export const isRecordsPage = (id: Page): id is 'risks' | 'improvements' | 'initiatives' => id === 'risks' || id === 'improvements' || id === 'initiatives'
