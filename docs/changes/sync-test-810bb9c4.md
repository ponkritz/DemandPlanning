---
bump: minor
---
**Added**
- **PI Review Meeting tools** — show the tools validated in the PI, counts by source, and upcoming expiries (PIR-227, PIR-228).
- **Tool Validations sources** — open each source in its own tab and create a manual-list table when adding a source. The master list adds tools through sources and removes sourced tools when they are no longer present in any Tool List source (TVL-37–TVL-40).

**Changed**
- **Home and navigation** — QMS-0025 sits below Home and My dashboard moves to My work. Sidebar headings, Home links and record buttons have updated styling (NAV-58).
- **Web and desktop runtime** — render through Preact compatibility to reduce the first download. Desktop installer builds are enabled separately with `BUILD_WINDOWS_INSTALLER` and `BUILD_MACOS_INSTALLER` (NFR-10, CI-14, CI-15).

**Fixed**
- **PI Review data and drafts** — preserve preview notes typed while Git loads. Review checks use fresh Git folders, retry records that could not be verified or saved, and retain an Azure DevOps read path when a stored review file cannot be used (PRT-12, PRT-15, PRT-20, DSC-05, DSC-08, DSC-09).
- **Write checks and failed saves** — apply field-specific Azure DevOps permissions and period locks when writing hours. Meeting saves require current access roles from Git. Failed Git saves stay in the queue for retry (CON-94, CON-101, CON-105, MON-25, TC-PIR-200, GIT-17, GIT-27).
- **Record number fields** — accept plain decimals and reject unsupported numeric formats before saving (RCF-04, KB-282).
