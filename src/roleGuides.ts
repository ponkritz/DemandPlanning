// DOC-35: the role guides (docs/roles/ROLE-GUIDES.md), one tab per section. The names are here without the text, so Search
// finds a role without loading the document (NAV-105); tests/role-guides.test.mjs compares them with the document.
export const roleGuideTabs = ['New joiner', 'Team Member', 'Scrum Master', 'Product Owner', 'People Manager', 'Admin', 'Tool Owner', 'Who may do what'].map((label) => ({ key: label.toLowerCase().replaceAll(' ', '-'), label }))
// The text of a section: from its heading to the next one of the same level.
export function roleGuideSection(source: string, label: string): string {
  const lines = source.replace(/\r\n/g, '\n').split('\n'), from = lines.indexOf(`## ${label}`)
  if (from < 0) return ''
  const next = lines.findIndex((line, at) => at > from && line.startsWith('## '))
  return lines.slice(from, next < 0 ? undefined : next).join('\n').trim()
}
// DOC-36: the name of a tab's Word file (docs/roles/kits/); "Who may do what" has none.
export const roleKitName = (label: string) => label === 'New joiner' ? 'New joiner kit.docx' : label === 'Who may do what' ? '' : `Role kit - ${label}.docx`
// Its file in the repository: "Role kit - Team Member.docx" is role-kit-team-member.docx.
export const roleKitFile = (name: string) => name.toLowerCase().replace(' - ', '-').replaceAll(' ', '-')
