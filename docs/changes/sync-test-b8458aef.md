---
bump: major
---
**Added**
- **Risks, Improvements and AI Initiatives** — dedicated pages and recording forms with shared Git storage, role-based management, searchable records and configurable fields (RSK-01–RSK-11, IMP-01–IMP-06, AII-01–AII-07, REC-01–REC-09, RCF-01–RCF-14).
- **PI Review** — shared review files are organized by PI and person. My PI Review adds a State filter. Meeting decks include per-person Learnings and Struggles, open risks, and repeat carry-over and long-running Feature reporting (DSC-01–DSC-14, PIR-201–PIR-207, PIR-211).
- **Content / Model Releases** — model releases identified from the S&S IT Windchill export appear with Content releases. PI meeting release totals include the mapped Windchill and model releases once (CMR-01–CMR-12, PIR-208–PIR-210).

**Changed**
- **Breaking record format change** — saving field definitions migrates the affected Risks, Improvements or AI Initiatives file to schema 2. Earlier app versions refuse that file. Update all clients before saving field definitions (RCF-01, RCF-09).
- **Desktop builds** — repositories build and publish installers when `BUILD_INSTALLERS` is `true`. CI still checks that the desktop app starts when installer publishing is disabled (CI-14, CI-15).
- **Startup and meeting settings** — more screens and actions load on demand to reduce the first download. Saved meeting presentation settings retain their full configuration, and Discussion reads skip work items whose source reports no comments (NFR-08, PIR-200, PIR-205).
