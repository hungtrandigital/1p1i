# Work-Item Traceability

**Purpose:** Track work across products, services, delivery projects, software systems, and business functions without forcing every task into one product backlog.

## Scope records

| ID | Meaning | Canonical record |
|---|---|---|
| `OFF-###` | Repeatable product or service offering | `2-offerings/products/<offer-slug>/overview.md` or `2-offerings/services/<offer-slug>/overview.md` |
| `PRJ-###` | Specific client or internal delivery project | `delivery/projects/<project-slug>/overview.md` or linked project repository |
| `SYS-###` | Software system with source code | `systems/<system-slug>/README.md` |

These are scope IDs, not tasks or folder names. Paths use stable descriptive kebab-case slugs, while IDs remain in metadata and registries. A project can cite multiple offering and system IDs. A service or delivery project may have no system. Keep the ID and assigned slug stable when a display title changes.

## Work-item IDs

Work IDs use `[DOMAIN]-[TYPE]-[SEQUENCE]`, for example `DLV-TASK-001`. Sequences are unique within domain and type across the repository; do not restart them for each offering or project. Keep already assigned IDs.

| Prefix | Domain | Typical location |
|---|---|---|
| `PRD` | Product epics, feature slices, requirements | `2-offerings/products/<offer-slug>/epics/` and linked product requirements |
| `CODE` | Implementation tasks, bugs, technical plans | Owning Epic dossier, `systems/<system-slug>/docs/work/`, or other owner identified in the [plan workflow](../workflows/plan-management-workflow.md) |
| `MKT` | Marketing campaigns, content, experiments | `4-commercial/marketing/` |
| `SAL` | Sales process, qualification, enablement | `4-commercial/sales/` |
| `PAR` | Partner program and channel enablement | `4-commercial/partners/` |
| `DLV` | Client or internal delivery tasks and milestones | `delivery/projects/<project-slug>/` |
| `FIN` | Financial plans and analysis | `5-financing/` |
| `OPS` | Operations, HR, legal, vendor work | `6-operations/` |
| `RES` | Research and discovery | `1-ideas/` |

Types include `EPIC`, `SLICE`, `TASK`, `BUG`, `EXPT`, and `SPIKE` as applicable. An Epic is a body of related work. A product Epic has one dossier linked from the backlog. A delivery Epic belongs in its project record. Sales and partner tasks may use their own scope directly.

## Required relationships

Persisted work items have YAML frontmatter, a fenced YAML metadata block for a section in the owning record, or an equivalent structured row in their canonical record. Each form must carry the applicable fields below:

```yaml
---
id: DLV-TASK-001
title: Deploy customer platform
type: task
domain: delivery
parent_id: -
related_ids: [SAL-TASK-001]
scope: -
offer_id: OFF-002
offer_ids: []
project_id: PRJ-001
system_id: SYS-001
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

- `parent_id` links work to another work item. Use `-` for a top-level item; do not fabricate a product epic solely to satisfy a parent field.
- `offer_id`, `project_id`, and `system_id` identify a primary scope. Use `offer_ids` and `system_ids` lists when work spans several; project records normally use the plural fields. Use `-` or `[]` where a field does not apply. At least one singular or nonempty plural scope ID, a valid non-`-` `parent_id`, or `scope: portfolio` is required. `parent_id: -` alone is insufficient. Use `scope: portfolio` only for work shared across all offers, such as a portfolio-wide partner program.
- `related_ids` connects peer work across domains. It does not replace scope IDs.
- `folder` is the current relative path to the work's canonical record. Use a link to another authorized repository or system where that record lives outside this repository.
- A product feature normally has `offer_id` and may have a parent product epic. A service delivery task normally has `project_id` and may cite the reusable service's `offer_id`. A system bug normally has `system_id`, plus `offer_id` or `project_id` only if those are affected.
- Keep client-specific data in the project record or authorized external system, not in the reusable offering definition.

## Registry

`8-governance/work-items-registry.md` is the cross-domain index. Record active work with ID, title, owner, scope IDs, parent, related IDs, and canonical link. Read detailed status in the owning record. Refresh registry links and active/completed grouping when work moves or closes. An Epic's authored implementation links are the source for the generated system README work list. Follow the [plan workflow](../workflows/plan-management-workflow.md) to refresh it.

## Lifecycle

A work item can move through `ideas`, `plan`, `execution`, `code`, `review`, and `completed` as relevant. Do not require code or product planning phases for a service delivery, sales, or partner task. A small fix can proceed directly from diagnosis to fix and review.

| Work | Start from | Scope and links |
|---|---|---|
| New product feature | Product overview, backlog, Epic dossier and any linked PRD | `offer_id`; Epic and Slice IDs as applicable; `system_id` for code |
| New repeatable service | Service overview and delivery model | `offer_id`; link commercial and delivery feasibility |
| Offer-level GTM | `4-commercial/offers/<offer-slug>/go-to-market.md` | `offer_id`; related MKT, SAL, PAR work |
| Customer deployment | `delivery/projects/<project-slug>/overview.md` | `project_id`, applicable `offer_id` and `system_id` |
| Sales or partner program | `4-commercial/sales/` or `partners/` | `offer_id` if offer-specific; otherwise `scope: portfolio` |
| Code fix | Owning system and technical plan if needed | `system_id`; link affected product/project IDs when known |

## Checkpoint history

Follow [task-checkpoints.md](task-checkpoints.md). Each code/delivery task retains its stable ID, latest snapshot, and append-only dated evidence. Shared framework/documentation work uses governance review evidence rather than fabricated product delivery. Changelog and registry link to the canonical task record.

## Checks

Before closing a work item:

1. Confirm its ID is unique and its parent or scope ID resolves.
2. Confirm related IDs and document links resolve, including links to another repository when used.
3. Update the domain record and `8-governance/work-items-registry.md`.
4. Update `8-governance/changelog.md` for repository changes. Update implementation progress only for code or product delivery.

See `0-agents/_core/file-placement-guide.md` for file locations and `AGENTS.md` for the offering, project, and system boundaries.
