import { builtInRepo, desktopDownloadsFor } from './appLocation.ts'

// MOV-04: installers are published by CI to one rolling GitHub release with fixed file names; the repository is the one
// Admin → App address names (where the app has moved), else the built-in one — so the links follow a move of the repository.
export const desktopDownloads = desktopDownloadsFor(builtInRepo)
export { desktopDownloadsFor }
export type DesktopOs = 'windows' | 'mac' | 'other'
export function detectOs(userAgent: string): DesktopOs {
  if (/windows/i.test(userAgent)) return 'windows'
  if (/macintosh|mac os x/i.test(userAgent) && !/iphone|ipad/i.test(userAgent)) return 'mac'
  return 'other'
}

