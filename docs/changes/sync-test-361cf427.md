---
bump: major
---
**Added**
- **Formula columns** — authorized users can add shared formulas to Azure DevOps query tables and Release tables, preview the results, and use them in sorting, search and CSV exports (QFC-01–QFC-17).
- **Tool Validations columns** — the Tool Owner and co-owners can configure master-list columns, including source mappings, allowed values and calculated fields (TVL-44–TVL-50).

**Changed**
- **Breaking Tool Validations file change** — the first save, including an automatic merge by an authorized user, upgrades `tool-validations.json` to schema 2. Older clients cannot read schema 2, so update all clients before saving the master list (TVL-46, LIM-583).
- **Tool Validations sources** — sources have separate Table and Source tabs for their rows, mapping and merge controls (TVL-51–TVL-54).
- **PI Review Meeting** — General / Misc is excluded from the full deck by default and can be included in Groups setup (PIR-275–PIR-278, SET-56).
- **Dashboard and Release Details** — My hours uses the Team Capacity columns, Release Details streams can be pinned, and QMS-0025 columns in Releases share a tint (MYD-33–MYD-36, QV-74).
