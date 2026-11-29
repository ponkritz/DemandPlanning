---
bump: minor
---

**Added**
- **Custom query (WIQL) for Table (Query) pages** — ＋ Add page… and Tool Validations ＋ Add tab… offer **Query: Saved query | Custom query (WIQL)** (Saved query first, as before). A custom query is a connection the app knows, the WIQL pasted from Azure DevOps (Edit query → WIQL — a flat list or a tree / direct-links query, checked with the same rules and messages as a stream connection's query) and a name; **Test query** runs it read only with your own PAT and shows the number of work items and the columns in the form (PGB-28, PGB-23, CON-78).
- **Stored as the query only** — the page file keeps `source.wiql` with the name, server, project and WIQL text (exactly one of a saved query and a custom query; the text capped at the stream queries' 50,000 characters), never a PAT or rows; a malformed one shows the page read only with the reason (PGB-29, PGB-27; LIM-266).
- **Read live like the stream queries** — each viewer reads the custom query with their own PAT through the stream queries' read-only WIQL runner; columns and their order come from its SELECT and ORDER BY; search, sort, Columns, Export, Group by / Filter by column and Insights work as for a saved query; without a PAT the page says why (PGB-30, PGB-24; LIM-267, LIM-268).
- **Change query…** — the page's owners change the query of a Table (Query) page from its ⋯ menu (saved ↔ custom, or edit the WIQL); the table's source stays fixed (PGB-31, PGB-26; LIM-269).
- **Features moved to a later PI stay in their PI's meeting** — the PI Review Meeting counts a Feature in a PI when its Iteration Path was in that PI: the history of the Features now in a later PI is read from Azure DevOps (the existing updates read, GETs only, a few at a time, once per page load, "Reading history · n of N") and a Feature that was in the PI is shown there as usual (PIR-91, PIR-93, PIR-95).
- **"Moved to PI X"** — the label on a moved Feature's slide and next to its title in the tables listing Features (PIR-92).
- **Carried forward by the move** — a moved Feature counts as carried forward even without Move to next PI = Yes, once when both; the Executive summary, Review completion, PI-over-PI trend, Repeat carry-overs and team dividers include it (PIR-94).
- **Nothing invented** — without a PAT, with the sample data or when a history cannot be read, those Features are left out and the job result says how many and why (PIR-93, LIM-263); a Feature moved twice counts in each PI it was in (LIM-264).
- **Features per group** — a slide after the Agenda with a bar chart beside a table: per group In the PI, Created during the PI, Closed and Carried forward, with totals; each group's divider shows the same numbers as KPI cards (PIR-98).
- **Feature slides by Assigned To** — inside each group the Feature slides by person, each person's first slide with a small heading (PIR-99).
- **Discussion colours** — Learnings on light green, Struggles on light red, both set in Edit meeting presentation… and refused below 4.5:1 contrast with the slide text (PIR-100, SM-382).
- **Team and Story reviews** — each Feature slide lists its Team with the hours booked in the PI (owner first); a member's comment headed "Story Review for PI …" on their User Story is shown after the owner's review; the Story Discussions are read in the same job, at most 200, those not read counted in the result (PIR-101…PIR-103, LIM-270, LIM-271).
- **PO & Team mapping** — a new Admin page right after Feature & PI setup with three sections and short descriptions only: Product Owners, Groups and Team members. Shown when your role may see at least one of them; the others are hidden. No file or key changes (SET-37).
- **Product Owners** — every Epic with its Product Owner in one table; Edit on a row picks the person, Save to Git saves it with the Epic setup (holders of “Edit the Epic setup”; read only with the reason for everyone else). Setup per Epic no longer shows or edits the Product Owner (SET-38, EPS-11, LIM-280).

**Fixed**
- **Form fields are clearly outlined** — the border of every input, pick list, text area and segmented control now uses a new colour token with at least 3:1 contrast against the page in the light and dark themes (WCAG non-text contrast); before, it was about 1.25:1 and the fields were hard to see, e.g. in the Change the query pop-up (UI-32).

**Changed**
- **Groups** — the presenting teams of the PI Review Meeting are now called Groups everywhere (Edit groups…, ＋ Add group…); the groups saved before are kept as they are (PIR-86…PIR-90, PIR-96).
- **General / Misc** — a built-in last group, name editable, with the Epics ticked for it and every Feature whose Epic is in no group (it replaces Other Features); shown only when it has Features (PIR-97).
- **Topics for discussion** — grouped by the Feature's Assigned To (Unassigned last), without the date; who raised a point only when it is someone else (PIR-99).
- **Groups** — the groups of the PI Review Meeting (Edit groups…, General / Misc) moved from the Meeting presentation panel to PO & Team mapping → Groups; the panel links there. The Agenda sentence stays in Edit meeting presentation… (SET-39, PIR-87, PIR-89, PIR-90).
- **Team members** — the Team tree moved from People & access to PO & Team mapping → Team members; an old link or Search settings ("team tree", "product owner", "presenting teams") opens the new place (SET-40, SET-41, CAP-62, SET-26…SET-28).
