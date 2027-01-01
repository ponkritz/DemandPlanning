// DOC-35: the role guides (docs/roles/ROLE-GUIDES.md), one tab per section. The names are here without the text, so Search
// finds a role without loading the document (NAV-105); tests/role-guides.test.mjs compares them with the document.
export const roleGuideTabs = ['Team Member', 'Scrum Master', 'Product Owner', 'People Manager', 'Admin', 'Tool Owner', 'Who may do what'].map((label) => ({ key: label.toLowerCase().replaceAll(' ', '-'), label }))
// The text of a section: from its heading to the next one of the same level.
export function roleGuideSection(source: string, label: string): string {
  const lines = source.replace(/\r\n/g, '\n').split('\n'), from = lines.indexOf(`## ${label}`)
  if (from < 0) return ''
  const next = lines.findIndex((line, at) => at > from && line.startsWith('## '))
  return lines.slice(from, next < 0 ? undefined : next).join('\n').trim()
}
