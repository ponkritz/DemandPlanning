import { roleKitFile } from './roleGuides'

// DOC-36: the Word kits of Role Guides (docs/roles/kits/). Each file is a part of its own that loads when its button is
// pressed, held as text: a desktop page (file://) cannot fetch a file next to it.
const kits = import.meta.glob<string>('../docs/roles/kits/*.docx', { query: '?url&inline', import: 'default' })
export async function readRoleKit(name: string): Promise<Uint8Array> {
  const load = kits[`../docs/roles/kits/${roleKitFile(name)}`]
  if (!load) throw new Error(`${name} is not in this version of the app.`)
  const data = await load()
  return Uint8Array.from(atob(data.slice(data.indexOf(',') + 1)), (letter) => letter.charCodeAt(0))
}
