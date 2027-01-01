import type { AzureWorkItem } from './domain'
import { HierarchyCreationError } from './azureDevOps.ts'

// DPF-05, CNB-02, IOB-03: the result of Create Features in bulk, the same for every stream. A Feature that exists although a
// step after it failed counts as created and is listed apart with what to do: creating it again would make a second one.
export function bulkCreateResult(total: number, label = '') {
  const done: string[] = [], incomplete: string[] = [], failed: string[] = []
  return {
    created: (text: string) => { done.push(text) },
    // Notes a failure; returns the items that were made before it, for the page's backlog.
    failure: (title: string, failure: unknown): AzureWorkItem[] => {
      const made = failure instanceof HierarchyCreationError ? failure.createdItems : []
      const text = `${title}: ${failure instanceof Error ? failure.message : 'failed'}${made.length > 1 ? ` Made: ${made.map((item) => `#${item.id}`).join(', ')}.` : ''}`
      if (made.some((item) => item.workItemType === 'Feature')) incomplete.push(text); else failed.push(text)
      return made
    },
    result: () => ({
      text: `${done.length + incomplete.length} of ${total} ${label ? `${label} ` : ''}Features created${done.length ? `: ${done.join('; ')}` : ''}.${incomplete.length ? ` Created, but not complete: ${incomplete.join('; ')}` : ''}${failed.length ? ` Not created: ${failed.join('; ')}` : ''}`,
      failed: failed.length + incomplete.length > 0,
    }),
  }
}
