import { chooseSetup, withLinkedStories, type FeatureSetups } from './featureSetup'
import { classificationOf, epicFieldsFor } from './epicSetup'
import { useEpicSetupFile } from './useEpicSetup'
import { useBulkEpic, useDpBulkDates, useDpStream } from './useStreamEpics'
import type { DpCreateContext } from './dpCreatePlan'

// DPF-17: the settings DP Create Features (bulk) and the New Feature form from a DP release both read — the DP bulk
// creation Epic (QV-59: mine, else shared; 0 when none is set), its Feature setup (the shared one first, STT-02 linked
// stories), its Release Classification (DPF-07) and Epic setup fields (EPS-03), and the DP date
// columns (DPF-13).
export function useDpCreateContext(featureSetup: FeatureSetups | null | undefined): DpCreateContext {
  // STR-25: a copy of DP uses its own bulk creation Epic.
  const epicId = useBulkEpic(useDpStream()).epicId ?? 0
  const epicFile = useEpicSetupFile()
  const chosen = chooseSetup(featureSetup, epicId, true)
  const setup = withLinkedStories(chosen.setup, epicFile?.storyTemplates)
  const epicFields = epicFieldsFor(epicFile, epicId)
  const dateColumns = useDpBulkDates()
  return { epicId, ...(chosen.source === 'defaults' ? { fromAllEpics: true } : {}), setup, classes: classificationOf(epicFile, epicId), ...(epicFields ? { epicFields } : {}), dateColumns }
}
