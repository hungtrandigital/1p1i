# Primary Workflow

This is the canonical task process shared by Codex, Claude Code, GitHub Copilot, and compatible agents. `AGENTS.md` is the always-on runtime router.

## 1. Establish context

- Resolve the Git root and treat all repository paths as root-relative.
- Apply the project identity firewall in `AGENTS.md`.
- Read only the context relevant to the request. Read `INDEX.md` before creating or moving files.
- Identify whether the task concerns an offering, a specific delivery project, a software system, or the shared portfolio. Resolve relevant `offer_id`, `project_id`, and `system_id` before choosing documents.
- Apply [mode/task boundaries](mode-boundaries.md) first: questions/diagnosis do not authorize fixes; plan readiness does not authorize implementation. Preserve an explicitly selected mode and document a material transition.
- Select the closest mode in `0-agents/mode/`: `chat`, `ideas`, `plan`, `code`, `execution`, `review`, `fix`, `deliver`, `boost`, `refactor`, or `audit`.

## 2. Compose skills

- Match the request to the discoverable composite skills listed in `AGENTS.md`.
- Read every selected adapter and its matched canonical child skill completely.
- Combine complementary skills; do not treat a multi-domain task as a reason to pick only one.
- Follow `skill-composition.md` for path resolution, host-tool translation, licensing, and version checks.

## 3. Decide whether to delegate

Use the role routing table in `AGENTS.md`.

- Delegate real, bounded work when two or more tracks are independent, a specialist is explicitly requested, or an independent review materially improves confidence.
- Translate canonical `@name` handoffs to the registered platform profile `role-name`.
- A prose mention is not a spawn. Use the host's subagent mechanism, wait for completion, and synthesize the results.
- The parent owns orchestration; subagents do not recursively delegate.
- Do not use multiple writers on the same files.

## 4. Apply the correct scope gate

- New product or feature: prioritize work in the relevant product backlog, then use its linked Epic dossier and PRD where relevant. Product strategy and architecture may be required before implementation.
- New repeatable service or commercial channel: use `role-commercial-lead` and, for delivery feasibility, `role-delivery-lead`. Link the work to its offering or `scope: portfolio`.
- Follow `0-agents/workflows/commercial.md` for sales, partner, and offer-level GTM work.
- Specific client or internal delivery project: use `role-delivery-lead` and its project scope. A project can use an existing system without creating a new product epic or system.
- Operating procedure or incident response: use `6-operations/processes/`; put cross-domain observations, alert evidence, and analysis in `7-monitoring-and-analytics/`. Keep technical monitoring setup in the owning DevOps or system docs, and route follow-up work to its domain owner.
- Existing approved work: follow its requirement, architecture, and plan.
- For plan placement and system README work links, follow the [plan workflow](plan-management-workflow.md). Pass the canonical work link and relevant scope IDs in handoffs.
- Maintenance, configuration, documentation repair, diagnosis, small bug fixes, and tests: proceed directly with relevant context and verification. Do not manufacture a product epic or implementation plan.
- Website audit: the parent reads the audit orchestrator contract; only the collector creates new evidence.

## 5. Execute and verify

- Produce the requested outcome: answer/read-only findings for Q&A or diagnosis, a plan for plan-only work, or the smallest complete change for an authorized implementation. Do not infer permission to mutate from this step.
- Run relevant lint, type, build, test, render, or structural checks. Never fake a passing result.
- For non-trivial code, use an independent code-review role after implementation.
- For repository document placement or link changes, use the docs-guardian role.
- Update `8-governance/changelog.md` for repository changes. Update implementation progress only for code/product delivery.

## 6. Complete

Persist the latest checkpoint under [task-checkpoint rules](../_core/task-checkpoints.md), update its current snapshot/registry, and link it from the changelog. Preserve history and record not-run/blocked stages; do not substitute a prose completion claim for evidence.

Return one synthesized outcome with file references, actual verification results, limitations, and remaining blockers. Use the handoff schema in `orchestration-protocol.md` for persisted multi-step work.
