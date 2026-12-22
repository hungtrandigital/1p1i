# Global Rules

These are the repository-wide rules that apply to all agents and modes.

## Project Identity (Mandatory)

- Follow the identity firewall in `AGENTS.md` even when a role or workflow is loaded directly.
- Reusable agent scaffolding, examples, starter headings, and clone-folder names are not project identity.
- Use an explicit user-provided name, then a non-placeholder value in `shared/context/current-scope.md`, then established organization or application metadata for the scope being changed. An offering name is not the repository identity.
- If no authoritative name exists, say “the project.” Treat starter labels, clone folder names and examples as scaffolding.

## Canonical References
- `0-agents/workflows/primary-workflow.md`
- `0-agents/workflows/orchestration-protocol.md`
- `0-agents/workflows/development-rules.md`
- `0-agents/workflows/commercial.md` (commercial work)
- `0-agents/_core/file-placement-guide.md`
- `0-agents/_core/work-item-traceability.md`

## Baseline Expectations
- Follow the primary workflow and orchestration protocol.
- Keep files in the correct locations and use kebab-case for new docs.
- Update changelog and progress tracking when required.

## Portfolio Model

- **Offering:** a repeatable product or service defined in `2-offerings/products/<offer-slug>/` or `2-offerings/services/<offer-slug>/`.
- **Delivery project:** a specific engagement or internal initiative in `delivery/projects/<project-slug>/`, or a linked separate repository when its access and lifecycle differ.
- **System:** a software asset in `systems/<system-slug>/`. A service or delivery project does not need a system.
- **Commercial:** shared marketing, sales, and partner practices in `4-commercial/`, with offer-specific go-to-market plans in `4-commercial/offers/<offer-slug>/`.
- **Operations:** shared operating procedures and incident response in `6-operations/`; domain-specific procedures remain with the owning domain.
- **Monitoring and analytics:** cross-domain observation, alerts, dashboards, and analysis in `7-monitoring-and-analytics/`. Keep metric definitions, technical monitoring configuration, and follow-up work with their domain owners.
- Do not duplicate one offering's source of truth in another folder. Link related offerings, projects, and systems by IDs.

## Minimum Docs Map (Quick Reference)

Use this map to reduce doc hunting. Apply only the section relevant to the task. Missing unrelated or placeholder documents do not block routine maintenance, configuration, documentation repair, diagnosis, tests, or small fixes.

### Implementation (code or infrastructure)
- `shared/context/current-scope.md`
- Owning Epic dossier and linked requirements (for a product feature)
- `3-technical/3.1-system-foundation/infrastructure.md`
- `3-technical/3.1-system-foundation/design-standards/system-design.md`
- `3-technical/3.1-system-foundation/architecture/domain-specs.md`
- `3-technical/3.1-system-foundation/architecture/api-contracts/`
- `3-technical/3.1-system-foundation/design-standards/coding-standards.md`
- Owning system README and `docs/work/` or the plan in the Epic/delivery record. See the [plan workflow](../workflows/plan-management-workflow.md).
- `0-agents/workflows/development-rules.md`

### Fix (bug)
- Same as Implementation, plus existing tests and failure context
- Plan optional only if a plan already exists; do not create duplicates

### Product or Plan
- `shared/context/current-scope.md`
- `1-ideas/` (relevant research)
- `2-offerings/products/<offer-slug>/overview.md` and `backlog.md` (if a product)
- `2-offerings/products/<offer-slug>/epics/` and linked reusable PRDs (if a product feature)
- `2-offerings/services/<offer-slug>/overview.md` (if a service)
- `delivery/projects/<project-slug>/overview.md` (if a delivery project)
- `8-governance/risk-register.md` (if risks identified)

### Research or Ideas
- `shared/context/current-scope.md`
- `1-ideas/market-research/summaries.md`
- `1-ideas/features/summaries.md` (if feature idea)
- Existing reports or feature docs before creating new ones

### Commercial, Creative, or Marketing Execution
- `shared/context/current-scope.md`
- `2-offerings/products/<offer-slug>/overview.md` or `2-offerings/services/<offer-slug>/overview.md` (relevant offer)
- `shared/assets/brand-guidelines/` (if exists)
- `4-commercial/offers/<offer-slug>/go-to-market.md` (if offer-level GTM is in scope)
- `4-commercial/marketing/`, `4-commercial/sales/`, or `4-commercial/partners/` (relevant execution area)
