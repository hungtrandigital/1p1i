# Repository Index

This is the canonical placement map for the reusable workspace. It contains no active project identity. Read the destination README and reuse its templates before adding a real artifact.

Repository folders and agent scaffolding do not define project identity. Follow the [identity rules](AGENTS.md#project-identity-firewall).

| Path | Purpose |
|---|---|
| [AGENTS.md](AGENTS.md) | Shared runtime router and work process |
| [0-agents/](0-agents/README.md) | Canonical roles, modes, rules, and workflows |
| [1-ideas/](1-ideas/README.md) | Research, hypotheses, and early ideas |
| [2-offerings/](2-offerings/README.md) | Repeatable product and service definitions |
| [3-technical/](3-technical/README.md) | Shared architecture, standards, implementation guidance, and DevOps |
| [systems/](systems/README.md) | Software source and system-specific documentation |
| [4-commercial/](4-commercial/README.md) | Marketing, sales, partners, and offer-level GTM |
| [5-financing/](5-financing/README.md) | Budgets, forecasts, projections, and financial reviews |
| [6-operations/](6-operations/README.md) | Procedures, people, legal, HR, and vendors |
| [7-monitoring-and-analytics/](7-monitoring-and-analytics/README.md) | Cross-domain monitoring, alerts, and analysis |
| [delivery/](delivery/README.md) | Specific delivery projects and reusable delivery templates |
| [8-governance/](8-governance/README.md) | Decisions, risks, changes, reviews, and work registry |
| [shared/](shared/README.md) | Shared context, assets, and document templates |
| [archives/](archives/README.md) | Historical material retained intentionally |
| [refactoring/](refactoring/README.md) | Repository-structure migration records |
| [IDE-SETUP/](IDE-SETUP/README.md) | Editor setup examples |

## Scope placement

- An offering is sold repeatedly and belongs under `2-offerings/`.
- A delivery project is a specific commitment and belongs under `delivery/projects/`.
- A system is a software asset and belongs under `systems/`.
- Early evidence stays under `1-ideas/` until it is promoted into an approved scope.
- Templates describe how to write an artifact; they must never be presented as live records.

For product work, open the owning product's backlog and follow the Epic link to its requirements, Slices, plan and acceptance. For system work, open the system README's generated Work section. The [plan workflow](0-agents/workflows/plan-management-workflow.md) defines where to write the underlying records.

Use stable descriptive kebab-case folder slugs. Store immutable `OFF-###`, `PRJ-###`, and `SYS-###` identifiers in metadata and registries rather than folder names.
