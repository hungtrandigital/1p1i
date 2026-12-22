# Orchestration Parameters

`AGENTS.md`, `0-agents/workflows/primary-workflow.md`, and `0-agents/workflows/orchestration-protocol.md` govern agent execution. This file is a quick role and placement map; it does not impose a fixed phase sequence.

## Scope routing

| Work | Primary role | Supporting role | Canonical output |
|---|---|---|---|
| Portfolio research | `role-market-research` | `role-business-analyst` | `1-ideas/market-research/` |
| Product offering and feature requirements | `role-product-strategist` | `role-system-architecture` | `2-offerings/products/<offer-slug>/` |
| Service offering and commercial model | `role-commercial-lead` | `role-delivery-lead`, `role-business-analyst` | `2-offerings/services/<offer-slug>/`, `4-commercial/offers/<offer-slug>/` |
| Sales process and partner network | `role-commercial-lead` | `role-marketing-expert` | `4-commercial/sales/`, `4-commercial/partners/` |
| Marketing campaigns | `role-marketing-expert` | `role-creative-director` | `4-commercial/marketing/` |
| Client or internal delivery project | `role-delivery-lead` | `role-system-architecture`, `role-fullstack-engineer` | `delivery/projects/<project-slug>/` or linked project repository |
| System architecture | `role-system-architecture` | `role-code-reviewer` | `3-technical/`, `systems/<system-slug>/docs/` |
| Source code | `role-fullstack-engineer` | `role-code-reviewer`, `role-devops` | `systems/<system-slug>/` |
| Finance | `role-finance-director` | `role-business-analyst` | `5-financing/` |
| Documentation placement and links | `role-docs-guardian` | Owning domain role | `INDEX.md`, owning README and document |

A project can use several offerings and systems. A service delivery project needs no product epic or software system unless that work truly exists. Use `offer_id`, `project_id`, `system_id`, and `scope: portfolio` as described in `0-agents/_core/work-item-traceability.md`.

For an operating procedure or incident response, select the role that owns the subject and keep the shared procedure in `6-operations/processes/`. Put cross-domain monitoring views and analyses in `7-monitoring-and-analytics/`; `role-docs-guardian` checks placement and links.

## Coordination

- The parent agent assigns bounded, independent work through the host's actual subagent mechanism, avoids concurrent writes to the same file, waits for results, and integrates them. An `@role` mention is only a routing hint.
- Read and update only the documents relevant to the task. New product work, delivery projects, commercial initiatives, and code fixes need different gates; do not force every task through all phases.
- Review is proportional to risk. Non-trivial code changes get independent review; structural documentation moves get link and placement review.
- Update `INDEX.md` when structure changes and `8-governance/changelog.md` for repository changes. Update implementation progress only for code or product delivery.
- Use `0-agents/workflows/orchestration-protocol.md` for persisted multi-step handoffs.
