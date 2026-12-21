// Synthetic connection presets for the tests: the same keys, IDs, names, view names and roles as the team's presets
// (which are company-internal and kept in the private Git storage, connection-presets.json), with made-up servers,
// organizations, projects and queries. Unit tests call setConnectionPresets(connectionPresetsFixture); E2E scenarios
// serve connectionPresetsFile() from their mocked GitHub.
export const exampleServer = 'https://tfs.example.invalid/tfs'
export const exampleCollection = 'ExampleCollection'
export const exampleOrganization = 'example-org'

const documentsQuery = (types, area) => `SELECT\n    [ID],\n    [Title],\n    [Work Item Type],\n    [Type],\n    [State],\n    [Area Path],\n    [Target Date]\nFROM WorkItems\nWHERE\n    [Work Item Type] = 'Document'\n    AND (${types.map((type) => `[Type] = '${type}'`).join(' OR ')})\n    AND [State] = 'Approved'\n    AND [Area Path] UNDER 'Example.Vault\\${area}'\nORDER BY [ID] DESC`

export const connectionPresetsFixture = [
  { key: 'time-writing-cloud', id: 'd131ca47855f4dcc85df4198cb0b48ae', name: 'Time Writing', viewName: 'QMS-0025', showInMenu: true, role: 'time-tracking', serverUrl: '', organization: exampleOrganization, project: 'Example', team: 'Example Team', query: '', creatorEmail: '', apiVersion: '' },
  { key: 'dp-completed', id: '93b332d0c3f8465488790b222f294b29', name: 'DP_Completed', viewName: 'DP [Completed Releases]', showInMenu: true, role: 'release-source', serverUrl: exampleServer, organization: exampleCollection, project: 'Example', team: '', query: "SELECT\n    [System.Id],\n    [SourceProgram],\n    [PsName],\n    [Release],\n    [System.Title],\n    [System.State],\n    [ReleaseIntent],\n    [DDTDate],\n    [DDTStatus],\n    [DRfHDate],\n    [DRfHStatus],\n    [DRPCDate],\n    [DRPCStatus],\n    [DRPEDate],\n    [DRPEStatus]\nFROM WorkItems\nWHERE\n    [System.WorkItemType] = 'Release'\n    AND [System.State] <> 'Removed'\n    AND [System.AreaPath] <> 'Example\\Recycle Bin'\nORDER BY [DDTDate] DESC", creatorEmail: '', apiVersion: '' },
  { key: 'cp-completed', id: '58472b40e87c42e88ff18af9acc0987e', name: 'Clinical_Completed', viewName: 'CP [Completed Releases]', showInMenu: true, role: 'release-source', serverUrl: exampleServer, organization: exampleCollection, project: 'Example.Vault', team: '', query: documentsQuery(['DHFI', 'Design History File Index'], 'Clinical'), creatorEmail: '', apiVersion: '' },
  { key: 'iocc-completed', id: '7894debde6ba4b7f9f7b73d249082b9c', name: 'IOCC_Completed', viewName: 'IOCC [Completed Releases]', showInMenu: true, role: 'release-source', serverUrl: exampleServer, organization: exampleCollection, project: 'Example.Vault', team: '', query: documentsQuery(['Verification Specification and Report', 'Release Notes'], 'IOCC'), creatorEmail: '', apiVersion: '' },
  { key: 'content-completed', id: '4b2217a9e3c6497e83991d6defb321f2', name: 'Content_Completed', viewName: 'Content [Completed Releases]', showInMenu: true, role: 'release-source', serverUrl: exampleServer, organization: exampleCollection, project: 'Example.Vault', team: '', query: documentsQuery(['DHFI', 'Design History File Index'], 'Content'), creatorEmail: '', apiVersion: '' },
]

// The file as it is kept in Git storage (connection-presets.json).
export const connectionPresetsFile = (presets = connectionPresetsFixture) => JSON.stringify({ schema: 1, kind: 'connection-presets', presets }, null, 2)
