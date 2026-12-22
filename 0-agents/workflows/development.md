# Development Workflow (Implementation)

This workflow defines how implementation work is executed in this repository.

## Preconditions (proportional to scope)

- For a product feature, use the owning Epic dossier and any linked PRD for approved requirements and acceptance criteria.
- For a service delivery project involving code, its `delivery/projects/<project-slug>/` scope and acceptance criteria and the relevant `2-offerings/services/<offer-slug>/overview.md` exist. Do not require a product epic unless the product itself changes.
- Relevant architecture inputs exist in `3-technical/3.1-system-foundation/` or `systems/<system-slug>/docs/`:
  - `infrastructure.md`
  - `design-standards/system-design.md`
  - `architecture/domain-specs.md`
  - `architecture/api-contracts/`
  - `design-standards/coding-standards.md`

If a material decision needed for this implementation is unresolved, request the owning product, delivery, or architecture role. Missing unrelated template documents do not block a bounded fix.

## Implementation Loop

1. Reuse the existing plan in the owning Epic, system work record, or delivery project. Create an appropriately scoped plan for substantial new work using the [plan workflow](plan-management-workflow.md).
2. Implement source code in `systems/<system-slug>/` only.
   - For new frontend components, use the owning system’s UI specification, applicable brand guidance and existing patterns. Consult a design mockup when the project has approved one.
3. Write tests for new code (happy path + edge cases + error cases).
4. Run local verification (lint/typecheck/tests/build) appropriate for the tech stack.
5. Update tracking docs:
	- Source record and generated system README work links when affected (see the plan workflow)
	- `3-technical/3.2-implementation/status/progress.md` (code-related)
	- `8-governance/work-items-registry.md` (with relevant scope IDs)
	- `8-governance/changelog.md` (always)
6. Request review:
	- @code-reviewer for code + docs quality gates
	- @docs-guardian for structure/link hygiene and domain-spec updates (implementation-level)

## Guardrails

- No new files without first checking for an existing home.
- No generic report files.
- No skipping tests or “fake green”.
- No architecture assumptions if docs are missing.
- Follow the applicable UI specification and existing system patterns.
