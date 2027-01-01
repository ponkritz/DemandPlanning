import { EmptyState, Page } from '../components/ui'

// BRITE (CON-84): a place held at the root of Release Details. Its exports, their columns and the release rules are
// not known yet; until then it counts nothing and is not in Pulse Check or the Monthly pack.
export function BritePage() {
  return <Page>
    <EmptyState title="BRITE is not set up yet." detail="Waiting for its export and rules. Until then BRITE counts nothing and is not in Pulse Check or the Monthly pack." />
  </Page>
}
