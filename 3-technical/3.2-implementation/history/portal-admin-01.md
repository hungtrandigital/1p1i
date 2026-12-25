# PORTAL-ADMIN-01: expanded admin page

- Scope: `nghean-innovation-workspace/dist/admin.html`, `admin.js`, `admin-core.js`, `admin.css`, and `tests/admin-core.test.js`
- Requested outcome: fix the left-aligned layout, add missing content and operations, and make the AI support explicit
- Status: full build (portal, admin page, account server) deployed to staging
- Requirement source: sections 3–8 of `shared/context/De_an_Portal_DMST_Nghe_An_v0.1.docx`

## Checkpoint 2026-12-22 (ICT)

- Done: full-width layout; reports, evaluation queue, results and AI assistant pages; direct intake of cases and briefs; case owner and priority; due-date extension; internal notes; bulk actions; assignment withdrawal; review drafts; filters; role permission table.
- AI assistant: rule-based simulation in the browser (summary, gaps with questions, classification, similar cases). Staff accept, edit or reject each suggestion; results are tied to a case version.
- Not done: real AI model, login, notifications, file attachments, editable categories, editable staff and expert lists.
- Branch / commit / push: not committed, not pushed.
- Tests: `node --test tests/admin-core.test.js`, 15 passed, 0 failed. Browser checks at 1920, 1280 and 375 px: main flows as coordinator, page access as one expert, authority and technical admin, no console errors. Not run: print output, CSV download, two tabs at once.
- Review: independent read-only review reported 9 findings, all fixed. Fixes were checked by tests and in the browser, not by a second review.
- Deployment: not deployed.
- Blockers: official staff list, evaluation rules and the 28 provincial briefs have not been provided.
- Next action / owner: project owner decides on deployment.

## Checkpoint 2026-12-22 11:58 ICT: staging deployment

- Done: uploaded `admin.html`, `admin.css`, `admin.js`, `admin-core.js`, `data.js`, `data-province.js`, `data-business.js` to the xeon host. All seven files were new there; no portal file was changed.
- Verification: public hashes match local at https://stg-1p1ip.prismate.online; all admin pages opened in a browser with no console errors; portal home still loads.
- Backup: `~/apps/1p1ip/backups/dist-20261222-pre-admin`.
- Not done: the portal update. The local portal was mid-edit in another session and failed to render (`LANG is not defined`).
- Note: the tunnel route changed from `1p1ip.prismate.online` to `stg-1p1ip.prismate.online` at 11:51, outside this task. The old name no longer resolves.
- Next action / owner: deploy the portal once its language and account work is finished.

## Checkpoint 2026-12-22: overview, experts, names, AI wording

- Done: five owner requests relayed by the coordinating session (AI note, realistic names, expert list, coloured overview, reports merged into overview).
- Files: `dist/admin.js`, `dist/admin-core.js`, `dist/admin.css`, `dist/admin.html`, `tests/admin-core.test.js`, `README.md`.
- Tests: `node --test` 29/29. Browser: roles, filters, CSV content, assignment to a new expert, 375 px layout.
- Not checked: print output, real CSV file download, behaviour behind the new account server.
- Review: pending in the coordinating session. Deployment: not done.

## Checkpoint 2026-12-22: review fixes F1-F7

- Done: exact-match renaming of old sample values (F1); step deadlines include extensions (F2); counts shown on chart segments and extra table columns (F3); filter-scope notes and an unfiltered "see all" action (F4); one definition of "in follow-up" (F5); README access notes (F6); detail table included in print, 9 pages reduced to 5 (F7).
- Tests: full `node --test` run passed, with new cases for F1, F2 and F5. F4 and F7 checked in a browser and by PDF.
- Not done: reading submissions from the new `/api/submissions` endpoint. The admin page still reads this browser's storage only; needs the owner's decision.
- Deployment: not done; handled by another session after the portal is final.

## Checkpoint 2026-12-22: stored unit names follow the catalogue

- Done: a stored catalogue problem (`na*`, `dn*`) takes the catalogue's current unit name only if the stored name is exactly the old name of that same id. Edited names and user-entered problems are kept.
- Files: `dist/admin-core.js`, `dist/admin.html` (`?v=20261222-9`), `tests/admin-core.test.js`.
- Tests: `node --test` 43/43. The rename test uses made-up new names.
- Browser check with the final names (data `?v=20261222-16`): from a store holding all 73 old names, 72 changed to the catalogue name and the one edited name was kept. No console errors. `node --test` 47/47.
- Deployment: not done; the portal session can now finalize.

## Next task: two-way link with the account server

- Approved by the owner on 2026-12-22, to start only after the pending deployment. The admin page reads submissions from the server and writes a shared admin store; authors read their own status and requests.
- Constraints: staff access is checked by the server per account, not by the role switcher. On a version conflict the page reloads and reruns the action. Records are keyed by user id plus item id.
- Open decision for the owner: what happens to submitted cases when an account is deleted.

## Checkpoint 2026-12-22 (ICT), staging deployment

- Done: portal, admin page and account server deployed to stg-1p1ip.prismate.online; admin files now require a staff account.
- Tests: `node --test`, 51 passed, 0 failed. Live checks: health, security headers, Secure cookie, guest redirect, staff sign-in, CSV content.
- Not checked: client IP through the tunnel, saving the CSV file, two devices.
- Known issue: at about 920 px wide the notice in the admin header is squeezed into a narrow column.
- Rollback: restore `dist` and `compose.yaml` from `backups/20261222-pre-accounts` on the server, then `docker compose up -d`. Keep `data/`.
- Next action / owner: fix the header notice; add scheduled database backups before real users join.

## Checkpoint 2026-12-22: expert records and evaluation rounds

- Done: experts live in `db.experts` (ids unchanged, ten samples added to older stores); create, edit, pause, resume with role checks in `execute()`, duplicate warning and log entries; "start evaluation" dialog on the Evaluation page, using the existing `assign` command; expert names column in the CSV; header layout at 800-1100px.
- Files: `dist/admin.js`, `dist/admin-core.js`, `dist/admin.css`, `dist/admin.html` (`?v=20261222-12`), `tests/admin-core.test.js`, `README.md`.
- Tests: `tests/admin-core.test.js` 25/25. Browser: add, edit, duplicate warning, assign, switch to the new expert, submit a review, pause, view as authority, technical admin and expert, CSV content, older store, 375px.
- Two-way link: drafted outside the repository, waiting for the server API and review. The expert list travels inside the shared store, so the agreed API does not change.
- Deployment: live on stg-1p1ip.prismate.online, 2026-12-22; both new buttons checked there.

## Checkpoint 2026-12-22: expert workspace

- Done: expert routes `#work`, `#done`, `#me`; scoring view in `viewSheet`; `readSheet` is the single check for both the review step and `submitReview`; `expertTasks`, `sheetProgress`; self pause and resume (`own` commands); drafts carry `draftAt` and are saved when leaving the sheet.
- Files: `dist/admin.js`, `dist/admin-core.js`, `dist/admin.css`, `tests/admin-core.test.js`, `README.md`.
- Review: independent reviewer, ten findings, all fixed. A sheet carries its assignment and version (`sheetKey`), so text for an old round cannot reach a new one; a newer draft from another tab is not overwritten; unsaved text is shown for copying when it cannot be saved. The fixes themselves were not reviewed again.
- Tests: `node --test` 62/62. Browser at 1440 and 375 px: draft, validation focus, review step, send, pause, empty state, direct links to unassigned cases, coordinator and authority pages.
- Problem `context` paragraphs (` // `): the admin page neither stores nor shows this field, so no change was needed.
- Not done: real expert accounts. The role switcher is still a simulation; staff access opens every role.
- Deployment: not yet.

## Checkpoint 2026-12-24 (ICT): officer per step

- Requested by the owner on 2026-12-24: more coordinator actions on a case, such as assigning who handles which step.
- Done: command `assignSteps` ("Phân công theo khâu") for the coordinator; one officer per working step (received, review, eligible, evaluating, decided, follow-up), stored as `stepHandlers` on the case; steps already passed are locked; each change is logged. `handlerNow` gives the officer of the current step and falls back to the overall owner; the case list column, the owner filter and the case header use it, and the progress tracker shows the name under each step. Sample cases m1, m3 and m6 carry assignments. `setHandler` still sets the overall owner.
- Files: `dist/admin-core.js`, `dist/admin.js`, `dist/admin.css`, `tests/admin-core.test.js`. No server change; the field is not in the parts of the store copied to experts or authors.
- Not done: the officer list is still the three sample officers; no notification to the assigned officer.
- Branch: `ui/quick-submit`, together with PORTAL-DIRECT-SUBMIT-01.
- Review: independent read-only review found no security, data-loss or exposure defect and two demo-visible gaps, both fixed: stores saved before this change now receive the sample assignments (unless the user already assigned that case), and the list cell names the overall owner too when it differs from the officer of the current step. Also fixed: no officer name under a skipped step; `setHandler` rejects ids that are not officers. Not fixed: in browser-only mode a stale second tab can overwrite another tab's assignment (logged, not silent).
- Tests: `node --test`, 232 passed, 0 failed.
- Browser (local server, shared store, one portal case): dialog, assignment of three steps, names under the tracker, log line, locked passed step, removal, no-change error, header, list column and filter; dialog at 375 px. Sample cases are absent in shared-store mode, so their assignments are covered by tests only.

## Checkpoint 2026-12-24 16:46 ICT: staging deployment of officer per step

- Deployed to stg-1p1ip.prismate.online with PR 87 (`e663de6`); details and verification in [PORTAL-DIRECT-SUBMIT-01](portal-direct-submit-01.md).
- Not run on the live site: the case view behind sign-in, including sample case m1.
