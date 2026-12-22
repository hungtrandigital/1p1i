---
id: OPS-TASK-002
title: Independent project startup
type: task
domain: operations
scope: portfolio
parent_id: "-"
owner: repository maintainer
status: completed
priority: medium
phases: [execution, review]
created: 2026-12-11
updated: 2026-12-11
folder: 8-governance/reviews/
---

# Independent project startup

The reusable source supplies structure and workflows. Each new project starts in its own directory, owns its Git configuration and keeps its ideas and delivery records there.

## Checkpoints

### 2026-12-11 — Domain records

- Kept the repository scope unassigned. The [context guide](../../shared/context/current-scope.md) and [delivery index](../../delivery/projects/README.md) explain where to record a new project's scope and engagements.
- Cleared assumed organizational policies, a dated hiring plan and a vendor list from the [operations strategy](../../6-operations/strategy.md). The [finance registry](../../5-financing/tracking/registry.md) now starts with empty work, metrics and fundraising tables.
- Pruned 21 empty, untracked directories from the offering, technical, commercial and archive areas after verifying each tree contained only directories.
- The domain scan found no external URLs, machine paths or known former project identifiers. The local link check resolved all 473 relative Markdown targets in the domain documents present at this checkpoint. `python -B 0-agents/_core/sync-system-work.py --check` reported zero systems, work links or stale READMEs. The domain `git diff --check` passed.
- Local edits on `main` in the previous source history. Publication and final copy verification are pending at this checkpoint. Deployment is inapplicable to the reusable source. The repository maintainer owns the final verification.

### 2026-12-11 — Independent startup verified

- Removed old example media, journals, editor settings, generated coverage databases and the saved tool catalog. The distributable tree contains the shared workflow and empty project registries. Recovery copies stay outside the source workspace.
- Tested both startup methods in the [README](../../README.md#start-an-independent-project) in empty directories. The archive reproduced all 951 tracked files, including dotfolders. The Git import reproduced the source tree, created one root commit, configured zero remotes and pushed successfully to a separate empty test repository.
- The full runtime check passed 556 assertions. The navigation suite passed 13 tests on Windows and skipped its POSIX permission test. The work-link checker and optional pre-commit hook both reported zero systems, work links and stale READMEs. The staged diff passed its whitespace check.
- Independent review identified two portability issues. The copy now exposes the project name field used by validation, and the optional hook ships with LF and executable mode. A follow-up review confirmed both changes.
- The owner approved a new Git history at the existing source URL. The old refs were backed up and the bundle verified before publication. The root commit and its CI runs provide the release evidence. This maintenance task has no application deployment.
