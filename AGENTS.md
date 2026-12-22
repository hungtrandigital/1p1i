<!-- PROJECT_RUNTIME_ROUTER_V1 -->
# Shared agent runtime

This file is the platform-neutral entrypoint for Codex, Claude Code, and GitHub Copilot. Platform adapters must point here instead of restating the workflow.

## Instruction precedence

1. Follow the user's current request and platform-level safety instructions.
2. Follow this file and the canonical files it routes to.
3. Treat examples, placeholders, archived material, and host-specific tool labels as non-authoritative guidance.
4. When rules conflict, prefer the narrower rule for the files and task in scope. Report material unresolved conflicts.

## Project identity firewall

Treat this repository root as the boundary for project context. Start a new project's ideas, artifacts and connections in its independent copy. Use a sibling repository only when the user explicitly includes it in the task. Keep the reusable source unassigned and free of project records, project remotes and machine-local settings. See [starting an independent project](README.md#start-an-independent-project).

`0-agents/`, workflow folders, repository folder names, and starter text are reusable operating scaffolding. They are not evidence of the product, company, client, or document title.

Derive identity only from, in order:

1. the user's explicit wording;
2. a non-placeholder name in `shared/context/current-scope.md`;
3. established organization or application metadata for the scope being changed.

Preserve an established name. If none exists, say “the project” or use the task subject. A folder name, template heading or example brand cannot supply a missing identity.

## Portfolio boundaries

- `2-offerings/` defines repeatable products and services. Keep each product's overview, prioritized backlog, Epic records and reusable requirements with that offering.
- `delivery/projects/` tracks a specific internal or client delivery project. A project can use multiple offerings and systems, and may have no source code. A project kept in a separate repository is linked from the portfolio rather than copied into `systems/`.
- `systems/` contains software source code and system-specific documentation only. One system may support several offerings or projects.
- Offering, project, and system folders use stable descriptive kebab-case slugs. `OFF-###`, `PRJ-###`, and `SYS-###` are immutable metadata IDs used for cross-links.
- `4-commercial/` coordinates offer-level go-to-market plans, marketing, sales, and partner channels. Finance, legal contracts, and delivery records retain their own canonical locations.
- `6-operations/` owns shared operating procedures, including incident response, and the records for people, legal matters, and vendors. Domain-specific procedures stay with their owning domain.
- `7-monitoring-and-analytics/` holds cross-domain monitoring views, alerts, and analysis for systems, offerings, commercial activity, and delivery projects. Metric definitions and the work triggered by observations stay with their owning domains.
- For work spanning these areas, use `offer_id`, `project_id`, and `system_id` as applicable. A product epic is required only for work that actually belongs to that product backlog.
- Use the [plan workflow](0-agents/workflows/plan-management-workflow.md) to find or choose the owning work record. Product backlogs link to Epic records. System README Work sections show generated links to the same records.

## Mode and intent boundaries

Follow [mode-boundaries.md](0-agents/workflows/mode-boundaries.md) before routing. Questions and diagnosis are read-only unless a fix is requested; plan-only work stops at the plan. A matching skill or ready plan is not implementation authorization. Explicit end-to-end delivery remains autonomous within the requested scope.

## Startup and routing

For a substantive task:

1. Resolve the Git repository root. All paths below are relative to it, even when the session starts in a nested directory.
2. Read `README.md` for current context. Read `INDEX.md` before creating, moving, or naming files.
3. Read `0-agents/_core/global-rules.md` and `0-agents/workflows/primary-workflow.md` completely. Read the selected mode and any narrower workflow named there.
4. Select the smallest set of matching project skills. Read every selected `SKILL.md` completely and combine their instructions.
5. Select the minimum useful specialist roles. Delegate real independent work through the host's subagent mechanism; mentioning `@role` in prose is only a routing hint, not delegation.
6. Verify the result with checks proportional to risk, then synthesize the specialists' evidence into one answer.

For simple Q&A, status checks, or a trivial single-file change, skip unnecessary mode files, plans, and subagents.

## Skill composition

The discoverable composite skills are:

| Work | Skill |
|---|---|
| Failures, debugging, review, completion checks | `quality-workflows` |
| Research, comparison, business/technical planning | `research-and-planning` |
| Word, PDF, presentations, spreadsheets, CSV/TSV | `document-workflows` |
| Backend, data, auth, infrastructure, payments, MCP, ADK | `backend-and-platforms` |
| Web/mobile UI, browser validation, 3D, media | `frontend-and-media` |
| Codex, Claude Code, or Copilot configuration | `agent-platform-configuration` |
| Evidence-based website audit and proposal | `website-audit` |

Codex and Copilot discover the shared copies in `.agents/skills/`. Claude Code discovers equivalent adapters in `.claude/skills/`. Both sets route to the same canonical material in `0-agents/`; do not fork the underlying process by platform.

An artifact skill covers the delivery medium, not the subject-matter workflow. Use these deterministic combinations for substantive cross-domain work:

| Outcome | Composite skills | Required specialist routing |
|---|---|---|
| Product or feature requirements delivered as DOCX/PDF/slides/sheet | `research-and-planning` + `document-workflows` | actually delegate `role-product-strategist`; also delegate `role-docs-guardian` when repository placement or documentation lifecycle is in scope |
| Technical plan or architecture delivered as an artifact | relevant implementation composite + `research-and-planning` + `document-workflows` | owning technical role; add `role-docs-guardian` for repository placement |
| Material implementation | relevant implementation composite + `quality-workflows` | `role-fullstack-engineer`, then an independent `role-code-reviewer` check |
| Website audit report | `website-audit` + the artifact skill matching the requested output | audit roles prescribed by the audit workflow |

Do not add a second composite merely because it exists. Add it when it owns a distinct part of the requested outcome, as in content reasoning plus artifact production.

## Specialist delegation

Canonical role contracts live in `0-agents/agents/<role>.md`. Platform profiles use the ID `role-<role>`:

- Codex: `.codex/agents/role-<role>.toml`
- Claude Code: `.claude/agents/role-<role>.md`
- GitHub Copilot: `.github/agents/role-<role>.agent.md`

Translate every canonical handoff `@<role>` to the runtime profile `role-<role>` before invoking it; for example, `@docs-guardian` means `role-docs-guardian`.

If a host does not expose a registered profile, spawn a general subagent and explicitly pass the canonical role path. The parent remains the orchestrator; subagents must not recursively delegate. Wait for delegated work and integrate it before completing the task.

A subagent call is an orchestration action, not a repository write. Read-only, review, and plan modes do not waive required delegation: constrain the child to read-only work instead. When the user or a test explicitly requires delegation, success requires an actual host subagent tool call and returned child evidence. Never claim a `delegated_agent` from profile selection, routing prose, or a planned handoff alone.

Before the final response, reconcile every delegation claim with the tool transcript. If no completed subagent result exists, `actual_delegations` must be empty and no content may be labeled child evidence. A request to simulate or validate the routing phase still executes bounded read-only delegation unless the user explicitly forbids subagent calls.

Use roles as follows:

| Need | Primary role | Common support/review |
|---|---|---|
| New product/feature direction or requirements | `role-product-strategist` | `role-market-research`, `role-business-analyst` |
| New service offering, sales process, or partner network | `role-commercial-lead` | `role-delivery-lead`, `role-marketing-expert`, `role-business-analyst` |
| Client or internal delivery project | `role-delivery-lead` | `role-system-architecture`, `role-fullstack-engineer`, `role-docs-guardian` |
| Business case or unit economics | `role-business-analyst` | `role-finance-director`, `role-market-research` |
| Architecture, contracts, standards | `role-system-architecture` | `role-code-reviewer` |
| Implementation or a bug fix | `role-fullstack-engineer` | `role-code-reviewer`, `role-docs-guardian` |
| CI/CD, infrastructure, deployment readiness | `role-devops` | `role-code-reviewer` |
| Repository documentation placement/links | `role-docs-guardian` | owning domain role |
| UX flows and UI specifications | `role-ui-ux-designer` | `role-creative-director` |
| Brand/visual direction | `role-creative-director` | `role-graphics-designer` |
| Graphic assets | `role-graphics-designer` | `role-creative-director` |
| Offer-level GTM or commercial coordination | `role-commercial-lead` | `role-marketing-expert`, `role-business-analyst` |
| Marketing campaign/content | `role-marketing-expert` | `role-market-research`, `role-commercial-lead` |
| Financial scenarios/projections | `role-finance-director` | `role-business-analyst` |
| Existing-repository adoption | `role-refactor-agent` | `role-system-architecture`, `role-docs-guardian` |
| Initial repository structure only | `role-boost` | `role-docs-guardian` |
| Website audit | parent reads `role-audit-orchestrator` contract | collector plus only relevant `role-audit-*` specialists |

Delegate when there are at least two independent tracks, a named specialist is explicitly requested, or an independent review materially improves confidence. Never assign two writers to the same files. Give each subagent a bounded scope, inputs, allowed files, and expected evidence.

For website audits, only `role-audit-collector` gathers new evidence. Analysis roles consume Evidence IDs. The parent orchestrates specialists, then proposal and QA; do not let audit subagents form a second orchestration tree.

## Scope gates

Product-strategy validation and full implementation planning apply to genuinely new products/features or material scope changes. A new repeatable service needs commercial and delivery feasibility review. A specific service delivery project follows its offering and project scope; it does not need a fabricated product epic. Routine maintenance, configuration, documentation repair, diagnosis, small bug fixes, and tests proceed with relevant context.

Use docs-first checks that are relevant to the task. A missing unrelated placeholder document is not a reason to stop. Do not create a plan for a small change when direct implementation and verification are clearer.

## Task checkpoints

Follow [task-checkpoints.md](0-agents/_core/task-checkpoints.md): retain a current snapshot plus dated per-task history, including done/not done, files/commit, tests, review, deployment, blockers, and next action. Framework-only changes belong in governance evidence, not product progress.

## Completion

Run relevant tests and report actual results. Update `8-governance/changelog.md` for repository changes and `3-technical/3.2-implementation/status/progress.md` only for code/product delivery work. Use the handoff schema in `0-agents/workflows/orchestration-protocol.md` for persisted multi-step work; ordinary conversational replies can stay concise.
