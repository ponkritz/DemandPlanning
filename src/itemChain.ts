import type { AzureWorkItem } from './domain'

// CAP-11: the parents of a work item (nearest first), found within its own organization: a work item's id is unique in
// one organization only, so an id alone could find an unrelated item of another one. An imported Historical hours row
// (organization "history", HIS-05) names a real Epic or Feature by id alone: it finds that item in any organization.
export interface ItemIndex { own: ReadonlyMap<string, AzureWorkItem>; any: ReadonlyMap<number, AzureWorkItem> }
const keyOf = (organization: string | undefined, id: number) => `${(organization ?? '').toLowerCase()}|${id}`
export function itemIndex(items: Iterable<AzureWorkItem>): ItemIndex {
  const own = new Map<string, AzureWorkItem>(), any = new Map<number, AzureWorkItem>()
  for (const item of items) { own.set(keyOf(item.organization, item.id), item); any.set(item.id, item) }
  return { own, any }
}
export function parentsOf(item: AzureWorkItem, index: ItemIndex): AzureWorkItem[] {
  const chain: AzureWorkItem[] = [], seen = new Set<number>([item.id])
  const above = (from: AzureWorkItem) => from.parentId == null ? undefined
    : index.own.get(keyOf(from.organization, from.parentId)) ?? (from.organization === 'history' ? index.any.get(from.parentId) : undefined)
  for (let current = above(item); current && !seen.has(current.id); current = above(current)) { chain.push(current); seen.add(current.id) }
  return chain
}
