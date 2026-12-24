# Change notes

Every pull request adds **one note here** instead of editing the version in `package.json` or the top of
`docs/RELEASE-NOTES.md` (CI-09). Name it after the change, with lower-case letters, digits and hyphens, for example
`docs/changes/story-templates.md`:

```markdown
---
bump: minor
---
**Added**
- **Story templates** — save a User Story's title and description as a template … (STT-01).

DF-123, SM-80; TC-STT-01.
```

- **bump:** `major` for a change that breaks existing data, the shared setup files or the way users work; `minor` for a
  new or changed feature; `patch` for a fix, a dependency update or documentation only.
- **Text:** the release-notes text of the change, with its requirement IDs; at least one `- ` line; `**bold**` labels,
  no `#` headings. CI adds the pull request number and the author's name.

After the merge, the job *Write release commit* (CI-11) takes the highest bump of the notes waiting, sets the new
version in `package.json`, writes their texts (each with "PR #N by <author>.") as that version's entry at the top of
`docs/RELEASE-NOTES.md`, removes the notes, regenerates `docs/SWBOM.md`, `docs/swbom.cdx.json` and
`docs/TRACEABILITY-MATRIX.md`, writes the row counts of `docs/DFMEA.md` and `docs/KNOWN-ISSUES.md`, and pushes one
release commit to `main`; the rest of the run builds, tags and publishes
that commit (CI-10). `pnpm test` checks the notes; CI fails a pull request without a note, or one that changes the
version itself.


## Ask the app coverage

For each new or changed feature, update its active requirement and User guide task. Use the same visible name in the guide and a separate minor or major change bullet of the form `- **Feature name** — description (ABC-01).` Put its primary ID first. Ask the app reads these labels automatically before and after release. Register pages and settings in the existing registries. Run `node --test tests/ask-the-app.test.mjs` to verify coverage. Keep help offline and free of models, telemetry and stored questions.
