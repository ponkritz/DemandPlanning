---
name: ask-app-coverage
description: 'How to keep Ask the app complete in the Demand Planning app. Use for each new or changed feature, page, Admin section, setting or on-page action: which registry to update, how to label the guide and the change note, and which tests to run.'
---

## Ask the app coverage

For each new or changed feature, update its active requirement and User guide task. Use the same visible name in the guide and a separate minor or major change bullet of the form `- **Feature name** — description (ABC-01).` Put its primary ID first. Ask the app reads these labels automatically before and after release. Register pages and settings in the existing registries. Run `node --test tests/ask-the-app.test.mjs` to verify coverage. Keep help offline and free of models, telemetry and stored questions.


### Admin action coverage

Declare each new Admin section or child in `src/settingsTabs.ts` with its visibility rights and required `actions` field. Use `view` for navigation, `catalogue` for page editors, or named commands with their existing page capabilities. Register editors once in `settingsCatalogue` with the correct section, child and change rights. Ask the app discovers them automatically. For a custom launch, wire the typed handler to the existing form. Never infer permissions from Git state. Keep save checks in the destination. Run TC-HLP-15 in `tests/ask-the-app.test.mjs` and the Ask browser scenarios.


### App action coverage

Register each feature's actions alongside its page in `src/askActions.ts`. Use the page's own permissions. Shared settings, profile entries, custom pages and authorized views are discovered from their registries. For new direct controls, register the command and have the destination consume it with `usePageCommand` under the same checks as its button. Keep row selection, confirmation and saving on the page. Run TC-HLP-16 and add coverage for new capabilities. Never store records or viewer-specific handlers in the search index.
