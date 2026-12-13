import { readFileSync } from 'node:fs'

// The app shell's source for the tests that check its code: src/App.tsx and the modules split from it, read as one text
// in this order, so a check finds a line wherever the shell keeps it and a "never" check covers every part of the shell.
export const appShellFiles = ['App.tsx', 'appModules.ts', 'useStartupSync.ts', 'useRoleStarters.ts', 'useLoadJobs.ts', 'useToolValidationsEnv.ts', 'useDpMilestones.ts', 'useSidebarState.ts', 'appHomeTiles.ts', 'useBarHeights.ts', 'appPageSettings.tsx', 'usePageGitChanges.ts', 'AppSidebar.tsx', 'AppPages.tsx', 'AppPageDialogs.tsx']

export const appShellSource = () => appShellFiles.map((file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8')).join('\n')
