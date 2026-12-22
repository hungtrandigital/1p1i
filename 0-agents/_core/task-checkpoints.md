# Task Checkpoints

## Purpose and scope

Keep a current state table and a durable task history, not only a completion message. This is documentation discipline, not an automated status collector.

The owning Epic or work document records the planned change and its status. The checkpoint snapshot and append-only history record what has actually been verified, reviewed, or deployed. A generated system README work list links to the sources for navigation.

- Code/system delivery: snapshot in `3-technical/3.2-implementation/status/progress.md`; one canonical history record per task in `3-technical/3.2-implementation/history/`.
- Non-code client/internal delivery: snapshot and history in the owning `delivery/projects/<project-slug>/` record; link from the cross-domain work registry. Do not invent a software system.
- Agent framework, workflow configuration, or documentation-only changes: evidence in `8-governance/reviews/`, indexed by the work registry and changelog. Do not count them as product delivery progress.
- Use the existing stable task ID. Allocate a unique ID under work-item traceability only if absent; no fabricated epic or system is needed for shared framework work.
- Every meaningful implementation/review/test/deployment milestone, interruption, blocker, and final handoff appends a dated checkpoint and updates the snapshot. Tiny edits within one uninterrupted task may be recorded together.
- Reuse the same task record on resumption. Link changelog entries to it; do not create a duplicate history for each retry.

## Evidence rules

Record: task ID, scope, requested outcome, done and not done, changed files, commit/branch if one exists, test commands and actual results, review findings/disposition, deployment state/environment, blockers, next action and owner.
Use explicit states: passed, failed, not run, blocked, or N/A with reason. A successful build is not deployment; local edits are not a commit or push; a static check is not runtime proof.
Do not invent percentages. If used, provide the counted numerator, denominator, scope, and observation time. Prefer clear status/remaining work.
Preserve earlier dated checkpoints. Corrections add a new dated entry and mark superseded claims; do not silently rewrite history.
Legacy placeholders are not actual tasks. Label them historical template content or move them into a clearly marked legacy section; preserve substantive history and its provenance.
Historical claims imported into a snapshot must say historical/not reverified. Do not retroactively claim tests, reviews, dates, or IDs were known then.

## Snapshot fields

| Task ID | Scope / outcome | Status and evidence date | Done | Remaining / blocker | Verification / deployment | Next action | History |
|---|---|---|---|---|---|---|---|

The snapshot summarizes the latest checkpoint; history contains exact commands, files, and evidence.

## Completion

Before final reply, update the task record, matching snapshot/registry, and changelog link. Report verification gaps honestly. Never claim all tasks, production, or acceptance are complete because one subtask passed.
Use [the checkpoint template](../../shared/templates/task-checkpoint-template.md).
