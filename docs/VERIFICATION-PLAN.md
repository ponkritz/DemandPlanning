# Verification Plan

Verification is defined in [TEST-PLAN.md](TEST-PLAN.md) (TP-DPH-001), against the requirements in [REQUIREMENTS-SPECIFICATION.md](REQUIREMENTS-SPECIFICATION.md) (SRS-DPH-001). This page summarises the automated part and the evidence to keep.

## Automated checks (every pull request and every push to main)

- `pnpm lint` (oxlint), with zero errors.
- `scripts/verify-version.mjs`: the package version is `x.y.z`, and a release tag matches it.
- `pnpm test`: Node test runner over `tests/*.test.mjs`, including the document checks: the traceability matrix is current and gap-free (`scripts/traceability.mjs --check`) and the Validation Package documents are consistent (`validation-package.test.mjs`). The coverage per requirement is in TEST-PLAN.md §7 and, generated, in TRACEABILITY-MATRIX.md.
- `pnpm test:e2e` (job "End-to-end tests", three parts side by side): the Playwright suite over the built web app, automating the repeatable UAT scenarios. A pull request runs the risk-based selection of CI-24; every push to main runs the whole suite before the web app, the installers and the release are published.
- `E2E_CPU_SLOWDOWN=4 pnpm test:e2e` (workflow "Nightly slow-machine tests", once a night on main): the same suite with the page on a CPU four times slower, to catch timing races (CI-12).
- `pnpm build:web` (`tsc -b && vite build`), which emits `build-info.json`.
- The Windows installer (NSIS) and the macOS universal disk image, each with SHA-256 sums, where CI builds them (Actions variables `BUILD_WINDOWS_INSTALLER` and `BUILD_MACOS_INSTALLER`, each `true` for its installer, CI-14).

## Manual verification

Run the L3 system test cases in TEST-PLAN.md §6 on the environments in §3. Record the results in §8, with the build number.

## Documents with every change

Every pull request that changes behaviour updates, in the same pull request: the requirement rows (REQUIREMENTS-SPECIFICATION.md), the test cases and the coverage matrix (TEST-PLAN.md §6 and §7), the UAT plan when a UAT case is added or retired, the README, the user guide (`docs/USER-GUIDE.md`; a change to a page it pictures is followed by `pnpm build:web && pnpm docs:shots` — and `pnpm docs:videos` when a clip shows it — with the new pictures in the same pull request, DOC-14), and the package documents the change touches (components, known issues, DFMEA, security assessment). CI's release commit regenerates the traceability matrix after the merge (CI-11). The Tool Documentation page bundles these files at build time, so the app always shows the documents of its own build.

## Evidence

Keep the following for each verified build:

- the CI run link (lint, test and build logs);
- `latest.json` and SHA256SUMS from `desktop-latest`;
- the completed result record;
- the Validation Package of the build (VALIDATION-PACKAGE.md with its signatures);
- screenshots for failed or UAT cases;
- the UAT sign-off.
