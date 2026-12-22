# plan

Use **Plan Mode** for roadmaps, requirements, architecture, and specs.

## Steps
1) Read `INDEX.md` for structure
2) Follow `0-agents/mode/plan.md`
3) Use product planning: `0-agents/agents/product-strategist.md`
4) Use architecture: `0-agents/agents/system-architecture.md`
5) Write Epic-specific requirements in the product Epic. Use `requirements/<feature>/prd.md` for reusable or separately reviewed product requirements. Define service scope in `2-offerings/services/<offer-slug>/`.
6) Define architecture/APIs in `3-technical/3.1-system-foundation/`
7) Document ADRs in `8-governance/decision-log.md`

## Output locations
- `2-offerings/products/<offer-slug>/` (overview, backlog, requirements)
- `2-offerings/services/<offer-slug>/` (service scope and delivery model)
- `delivery/projects/<project-slug>/` (project-specific scope and acceptance)
- `3-technical/3.1-system-foundation/` (system-design, domain-specs, api-contracts, infrastructure)
- Owning Epic, system work record, or delivery project, per `0-agents/workflows/plan-management-workflow.md`
- `4-commercial/offers/<offer-slug>/go-to-market.md`
- `5-financing/plans.md`
- `8-governance/decision-log.md` (ADRs)

## Handoff
Use the orchestration format in `0-agents/mode/plan.md` (`Current mode: plan`, files, blockers, next agent).
