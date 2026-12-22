---
id: OPS-TASK-001
title: Epic and system documentation navigation
type: task
domain: operations
scope: portfolio
parent_id: "-"
owner: repository maintainer
status: completed
priority: medium
phases: [plan, execution, review]
created: 2026-12-08
updated: 2026-12-11
folder: 8-governance/reviews/
---

# Epic and system documentation navigation

## Approved migration plan

The product reader can open one Epic and find its requirements, Slices, implementation and acceptance. The system reader can open the system README and reach the same implementation records. This is a shared repository workflow change. The workspace currently has no registered local systems or live Epic records to migrate.

| Existing role or path | Destination |
|---|---|
| Full product Epic in the product backlog | Product-owned `epics/<slug>.md`. The backlog retains prioritization and links. Reusable PRDs stay with the product. |
| Global `3-technical/3.2-implementation/plans/` | Coordinated implementation in the Epic, independent changes in the owning system's `docs/work/`, engagement-specific coordination in the delivery project. Preserve old planning guidance in the archive. |
| Placeholder `3-technical/3.2-implementation/history/epics/` | Retire the empty scaffold. Per-task evidence remains in the existing implementation history. |
| Manually maintained system work lists | Generated block in each local system README, derived from authored Epic implementation links and system work records. |

## Delivery slices and acceptance

1. Align the placement guide, operating modes, READMEs and templates. The old shortcuts are retired after scanning their inbound links.
2. Generate the system README view from the same implementation links visible to Epic readers. Verify direct anchors, deterministic refresh and nonmutating drift checks.
3. Verify two systems in the same Epic, independent work with the same name, and shared system work referenced by two Epics. Preserve user edits and all live status and history.

## Checkpoints

- **2026-12-08, plan**. Outcome and migration approved by the user. Implementation, review and verification pending. Existing user changes are outside this task. No deployment applies.
- **2026-12-08, implementation**. Updated the placement rules, agent workflows, templates and navigation. Moved four former plan documents to the [archive](../../archives/2026-12-08-legacy-implementation-plans/README.md). Retired seven empty or boilerplate tracked files. Existing implementation evidence and unrelated working-tree edits were preserved.
- **2026-12-08, review and verification**. Independent review identified anchor generation, duplicate rows for a shared work file and POSIX permission handling. All three were resolved. Regression tests also cover grouped Epic companion links, validation failures and concurrent edits. The Linux suite passed 14/14 with 195/195 executable statements and 98/100 branches covered. Windows passed all 13 applicable tests. The repository drift check passed with zero registered local systems. A focused Markdown check found 194 resolvable local links. `git diff --check` passed. The pre-existing runtime adapter check still rejects the root README's portfolio placeholder. The pre-existing Claude mode workflow references a missing script.

- **2026-12-09, rule alignment**. Updated `AGENTS.md`, the Claude adapter, canonical role contracts and plan/system creation workflows, Deliver and review modes, and Cursor command templates. Local ignored Claude profiles, workflows, and hooks now point to the canonical plan workflow. Reviewed route coverage with the code reviewer and aligned the legacy profiles with the docs guardian. `git diff --check`, the live Work drift check, the scoped obsolete-path scan, Node syntax checks, and the direct Claude prompt hook smoke test passed. The repository-wide adapter validator still stops at the pre-existing README placeholder error. Legacy add-on slash commands remain outside the shared workflow. Local edits only. No commit, push, or deployment.

- **2026-12-09, adapter-validator follow-up**. The identity assertion still required the retired README placeholder. It now accepts the neutral starter title when scope has no established name and still verifies an established name when one is present. `INDEX.md` explicitly points to the identity firewall. The full validator, including Codex discovery, passed all 556 assertions. Five focused identity cases and `git diff --check` also passed. Local edits only. No commit, push, or deployment.

- **2026-12-11, publication checks**. Prepared the workspace cleanup and navigation updates for `origin/main`. The Windows navigation suite passed 13 tests and skipped one POSIX-only test. The system README drift check reported zero stale files, and the runtime-adapter validator passed 556 assertions. Code and documentation reviews found no publication blockers. The existing Claude mode workflow still points to a script absent from Git.

## Implementation handoff on 2026-12-09

- **Current mode** — refactor, complete. The [workflow](../../0-agents/workflows/plan-management-workflow.md) and [systems guide](../../systems/README.md#refresh-system-work-sections) are the entry points.
- **Actual roles** — `role-refactor-agent` audited migration paths, `role-docs-guardian` aligned documentation, `role-fullstack-engineer` implemented the generator and fixtures, and `role-code-reviewer` reviewed the implementation.
- **Commit and deployment** — local working tree on `main`. No commit, push or deployment. The new CI checks were exercised locally.
- **Limitations** — the starter has no live Epic or system records. Test fixtures supply both views. A local cleanup command was rejected by execution policy. The retired folders contain no tracked files and empty local containers can be left in place.
- **Next owner** — repository maintainers use the [Epic template](../../2-offerings/templates/product/epic-template.md) and system README block for the next scoped change.
