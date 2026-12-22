# File Placement Guide

This is the canonical map for new repository documents. Consult `INDEX.md` before creating or moving files. Reuse an existing scoped document before creating another one, and use kebab-case for new names.

## Scope boundaries

| Scope | Meaning | Canonical location |
|---|---|---|
| Offering (`OFF-###`) | A repeatable product or service | `2-offerings/products/<offer-slug>/` or `2-offerings/services/<offer-slug>/` |
| Delivery project (`PRJ-###`) | A specific client or internal engagement | `delivery/projects/<project-slug>/` or a linked separate repository |
| System (`SYS-###`) | A software asset with source code | `systems/<system-slug>/` |

Folder names use stable descriptive kebab-case slugs (`<offer-slug>`, `<project-slug>`, `<system-slug>`). `OFF-###`, `PRJ-###`, and `SYS-###` are immutable IDs stored in overviews and registries, not directory names. Do not rename a slug merely because a display title changes.

An offering may be used by many projects; a project may use several offerings and systems; a system may support many offerings and projects. Project records use `offer_ids` and `system_ids` lists. A project or service without code does not belong in `systems/`. Do not infer the repository's identity from any one offering or client project.

## Canonical locations

| Content | Location | Rule |
|---|---|---|
| Repository scope and identity | `shared/context/current-scope.md` | Describe the repository, not one offering or engagement |
| Early product, service, market, commercial, or technical idea | `1-ideas/product/`, `1-ideas/services/`, `1-ideas/market-research/`, `1-ideas/marketing/`, or other relevant idea domain | Link to the approved offering or project when promoted |
| Product overview | `2-offerings/products/<offer-slug>/overview.md` | One per product |
| Product backlog | `2-offerings/products/<offer-slug>/backlog.md` | Prioritize and link to Epic dossiers |
| Product Epic | `2-offerings/products/<offer-slug>/epics/<epic-slug>.md` | One dossier for scope, Slice acceptance and coordinated implementation; use `<epic-slug>/README.md` when the dossier spans multiple files |
| Product requirements | Epic dossier for Epic-specific requirements, `2-offerings/products/<offer-slug>/requirements/<feature>/prd.md` for reusable requirements | Link to the authoritative requirement from affected Slices |
| Service definition | `2-offerings/services/<offer-slug>/overview.md` | Repeatable promise, scope boundaries, deliverables, acceptance model |
| Offer-level go-to-market plan | `4-commercial/offers/<offer-slug>/go-to-market.md` | One per market-facing offering; link to its overview |
| Shared marketing practice and assets | `4-commercial/marketing/` | Personas, campaigns, content, channel plans |
| Campaign brief template | `4-commercial/marketing/templates/campaign-brief-template.md` | Copy for a new campaign; do not edit the template into a live campaign |
| Shared sales practice | `4-commercial/sales/` | Qualification, stages, proposal templates, handoff playbooks |
| Partner network and channel sales practice | `4-commercial/partners/` | Program rules, enablement, referral or reseller process |
| Shared funnel metrics | `4-commercial/performance/metrics-glossary.md` | One definition for cross-functional commercial measures |
| Client or internal delivery project | `delivery/projects/<project-slug>/overview.md` | Scope, owner, linked offers/systems, deliverables, acceptance, repository link |
| Project delivery records | `delivery/projects/<project-slug>/` | Project-specific plans, decisions, status and acceptance; link to external systems where used |
| Cross-system architecture and standards | `3-technical/3.1-system-foundation/` | Only concerns shared by systems in this repository |
| System-specific architecture, APIs and source | `systems/<system-slug>/` | Source code in the system; system docs in its `docs/` folder |
| Independently managed system change | `systems/<system-slug>/docs/work/<change-slug>.md` or the owning repository | Keep system-owned maintenance and separately released or reusable changes here; link from each affected Epic |
| Shared technical initiatives and code delivery evidence | `3-technical/3.2-implementation/` | Shared initiatives without a more specific owner, plus the code-delivery checkpoint snapshot and history |
| Infrastructure and deployment | `3-technical/3.3-devops/` | Shared DevOps; system-specific detail may live in `systems/<system-slug>/docs/` |
| Financial plans and models | `5-financing/` | Budgets, margins, projections and funding; link to offers/projects |
| Shared operating procedures and incident response | `6-operations/processes/` | Keep response steps with operational actions; domain-specific procedures stay with their owner |
| Signed agreements, legal policy, vendors, HR | `6-operations/` | Keep legal records separate from sales playbooks |
| Monitoring views, alerts, and analytics | `7-monitoring-and-analytics/` | Report across domains; metric definitions and follow-up work stay with their owner |
| Cross-domain work registry | `8-governance/work-items-registry.md` | Index work across offerings, projects, systems, and functions |
| Decisions, risks, changes | `8-governance/decision-log.md`, `risk-register.md`, `changelog.md` | Update in place |
| Archived material | `archives/` | Move with a pointer; do not silently delete history |

Template sources are `2-offerings/templates/product/`, `2-offerings/templates/service/overview.md`, `4-commercial/offers/template/go-to-market.md`, and `delivery/templates/`. A template is never an active offering or project record.

## Routing examples

- A new capability in a reusable product: prioritize it in the backlog, write or update the Epic dossier, and record implementation links by `system_id` using the [plan workflow](../workflows/plan-management-workflow.md). Keep durable architecture and contracts with their owning system.
- A change to a shared authentication system used by two Epics: maintain one work record beside the authentication system and link to it from each Epic. Each Epic keeps its own product acceptance.
- A new service package: define the repeatable service in `2-offerings/services/<offer-slug>/`; commercial planning goes to `4-commercial/offers/<offer-slug>/`; delivery templates live in `delivery/templates/`.
- A deployment for a particular client: create or link `delivery/projects/<project-slug>/`; reference the service/product offers and any platform systems. Client-specific decisions stay in the project record, not the reusable service overview.
- A sales opportunity or partner program: process and enablement belong in `4-commercial/sales/` or `4-commercial/partners/`; a won opportunity is handed to delivery. A CRM or signed contract may remain in its authorized external system, referenced by ID.
- Campaign or content work: strategy for one offer belongs in its GTM plan; campaign execution belongs in `4-commercial/marketing/`; do not place marketing assets in `systems/`.
- An incident: keep the shared response procedure in `6-operations/processes/incident-response.md`; put alert evidence and analysis in `7-monitoring-and-analytics/`; record remediation in the affected system, project, or other owning domain.
- A business risk spanning scopes: record once in `8-governance/risk-register.md` and link the affected IDs.

## Work-item metadata

Every persisted epic, task, bug, experiment, or plan has a unique ID and enough scope to find its owner:

```yaml
---
id: DLV-TASK-001
parent_id: -
related_ids: []
scope: -
offer_id: OFF-001
offer_ids: []
project_id: PRJ-001
system_id: -
system_ids: []
owner: '@delivery-lead'
status: planned
priority: medium
phases: [plan]
created: YYYY-MM-DD
updated: YYYY-MM-DD
folder: delivery/projects/<project-slug>/
---
```

Use `-` for an inapplicable singular scope field and `[]` for an inapplicable plural field. `offer_id` and `system_id` name a primary scope; `offer_ids` and `system_ids` allow work spanning several. At least one of a **non-`-`** `parent_id`, a singular or nonempty plural scope ID, `project_id`, or `scope: portfolio` must identify the work's context. `parent_id: -` alone does not satisfy this rule. Use `scope: portfolio` only for a genuinely shared initiative such as a partner program across all offers. `parent_id` is a work-item relationship, not a substitute for the offering or project. A standalone scoped service or sales task may have `parent_id: -`; a product feature slice normally points to its product epic. Use domain prefixes `PRD`, `CODE`, `MKT`, `SAL`, `PAR`, `DLV`, `FIN`, `OPS`, and `RES` as defined in `work-item-traceability.md`. Register active work in `8-governance/work-items-registry.md`.

## Naming and review

- Use stable IDs for offerings, projects, and systems. Keep assigned folder slugs stable; change display titles in the overview without breaking paths.
- Use kebab-case for new Markdown files and directories. Keep templates and active records visibly separate.
- Check whether an existing canonical file can be updated before creating another. Consult `role-docs-guardian` for a new document type or ambiguous placement.
- Check relative links after moves. Update `INDEX.md`, the owning README, and `8-governance/changelog.md` for structural changes.
- Update `3-technical/3.2-implementation/status/progress.md` only for code or product delivery, not a commercial or delivery documentation change.
