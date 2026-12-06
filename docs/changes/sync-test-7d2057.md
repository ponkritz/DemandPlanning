---
bump: minor
---
**Added**
- **Connection speed** — My settings shows recent Azure DevOps fetch measurements and a Normal or Heavy classification for each connection. Measurements and overrides stay on the current browser or desktop app. Admins can configure the shared classification thresholds. The classification is informational in this release (SPD-01–SPD-08).

**Changed**
- **Refresh after a save** — supported edits update the loaded Time Writing backlog with the records verified in Azure DevOps. Creates, bulk closes, parent changes and failed writes still trigger a full refresh (SPD-09, SPD-10, ATM-06, ATM-09).
- **Code cleanup** — consolidated duplicate helpers and removed unused code and styles.
