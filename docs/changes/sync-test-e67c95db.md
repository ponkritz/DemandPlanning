---
bump: minor
---

**Changed**
- **My PI Review: Update review in one table** — the bulk pop-up shows every field per Feature: **Learnings**, **Struggles** and **Additional Remarks** are text cells in each row, next to Move to next PI, Reason (optional), Review meeting and Result; the section "For all Features", its "Keep each Feature's own / Use the shared text" and the column **Starts from** are removed. Each row is **preloaded** from that Feature's review (a Feature without one starts with the form's defaults, Move = No); **Apply to all…** fills a paragraph column for every row and asks first, naming the Features whose text it replaces (PIR-130, PIR-132, PIR-133; PIR-82, PIR-83 changed).
- **No Learnings and No Struggles** — the single tick box "No learnings or struggles" is split into two, one under each field, in the bulk table (per row), in Review… / Edit review… and in the Close pop-up; a review that says "None" there opens with the box ticked; older reviews still read (PIR-131; PIR-27 changed).
- **One way to update several reviews** — with two or more Features ticked in My PI Review, the row buttons Review… / Edit review… / Convert… are hidden and the **Actions** column heading shows **Update review for N…**; the bar shows only "N selected · Clear selection"; with one ticked the row buttons stay (PIR-134; PIR-36, PIR-80 changed).

**Added**
- **PI Review Meeting template (PowerPoint)** — Admin → Feature & PI setup → PI Review form → Meeting template: Upload template… / Replace template… / Remove template for a .pptx kept only in the Storage repository (`pi-meeting-template.pptx`), never in the app; its first three slides are the Title, Group divider and Feature slide layouts; the placeholders listed in a table, an unknown one named in a warning; the upload checked as untrusted input (size, zip bomb, part names, DOCTYPE, macros, three slides) (PIR-110, PIR-111).
- **Download .pptx** on PI Review next to Conduct PI Meeting — the whole meeting as one PowerPoint deck: the Title, each group's divider and one Feature slide per reviewed Feature from the template with the placeholders filled (Story reviews under the member's name, long text shrunk to fit), in the Slides order with the hidden slides left out; every other slide as PowerPoint text and tables in the template's look, charts as their tables with a note; slide number "n / N" left and the Org name right on every slide but the title; the Learnings and Struggles colours where the template sets no fill (PIR-112…PIR-117).
- **Built-in PowerPoint layout** — without a template the deck uses a layout like the HTML deck; Download built-in template gives it as a starting point (PIR-118).
- **Historical hours in the PI Review Meeting** — for a PI that started before Time Writing in the app, Hours per Epic, Utilization, the hours trend and the previous PI's hours (HTML deck and .pptx) take every month before the cut-off of Admin → Data & history → Historical hours from the history (per person and Epic) and the months from the cut-off on from Azure DevOps — never both for a month, the Dashboard's own merge (PIR-150, PIR-154, PIR-155, PIR-156, HIS-05).
- **Where the hours come from** — each such slide says once "Hours before {cut-off month} from Historical hours"; Epic and month rows holding them are marked "incl. historical"; a month before the cut-off without Historical hours shows "—" with the reason and is left out of the team utilization (PIR-151, PIR-153).
- **Team hours with mapped history** — before the cut-off a Feature's Team hours count the historical rows mapped to that Feature (the workbook's Feature column, now also headed just "Feature"), from it on Azure DevOps; the Team line says "before {cut-off month}: only Historical hours mapped to this Feature" (PIR-152, PIR-157, HIS-02, HIS-04, HIS-10).

**Documentation**
- **Independent review of streams and Epics** — `docs/reviews/2026-11-29-streams-epics-independent-review.md`: 108 merged findings (21 High), the as-built mapping table (one row per stream: source of truth, how it is read, Release page, Pulse Check rule, its Epics and where they are set), the settings-location register, the defaults register and the options for the Capabilities Epics; the review records findings against the upstream snapshot.

**Dependencies**
- oxlint 1.94.0 → 1.95.0 and @types/react 19.3.1 → 19.3.3, within their ranges; the SWBOM is regenerated.
- vite stays at 8.3.8: with vite 8.4.0, `vite preview` often did not start when several start at once (6 of 8 timed out after 30 s), which broke the end-to-end suite.
