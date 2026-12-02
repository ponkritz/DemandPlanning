---
bump: major
---

**Changed**
- **Git storage migration (GIT-41…GIT-45):** the first **Save to Git** moves the shared planning settings into seven JSON files under `setup/` in one commit. Later saves write only the parts that changed. Once the parts exist, updated clients read them. Older clients continue using `planning-data.json`, whose values then diverge. Update all web and desktop clients before editing shared settings. This migration leaves private Tool Validation Package files in their existing folder.
- **Team Capacity (CAP-68…CAP-72, ACT-11):** the team list includes members without Time Writing, highlights missing plans and shows when a person starts counting. Equivalent names and email matches can recover profile dates. Time Writing displays one percentage of capacity.
- **PI Review (PIR-190, PIR-194…PIR-198):** the meeting deck and template checker read text produced by additional PowerPoint editors. Feature slides use the configured meeting advice and supported review fields; long person names retain their saved arrangement. Template files belong in private storage.
