# Plan Management Workflow

Use this workflow with the [placement guide](../_core/file-placement-guide.md), [work-item traceability](../_core/work-item-traceability.md), and [task checkpoints](../_core/task-checkpoints.md).

## Find and choose the owner

1. For product work, start at the offering backlog and open the linked Epic dossier. For a system change, start at the owning system README and open its **Work** section or the existing record under `docs/work/`. For an engagement, start at the delivery project overview. Use the work registry for an ID lookup across scopes.
2. Define the scope, implementation sequence, acceptance and verification for substantial work. Reuse the existing source record and keep a small bounded change proportional.
3. Put a plan for a single product outcome and coordinated acceptance in the Epic dossier, including per-system sections when useful. Put independently owned, released, reused, or maintained technical work in the owning system's `docs/work/<change-slug>.md`. Keep engagement-specific plans with their delivery records. A genuinely shared technical initiative without a product, system, or project owner may use the shared implementation area; shared framework changes use governance evidence.
4. Use one Markdown file per Epic by default. Use `epics/<epic-slug>/README.md` as the canonical entry only when independently reviewed or maintained material warrants separate files. Link reusable PRDs, contracts, and runbooks from the Epic.
5. Route by the outcome and accountable owner. A product acceptance outcome can span several systems within one Epic. When multiple Epics depend on one independently owned system change, reuse its system work record and link it from each Epic. For routine maintenance, use the owning system and create a plan only when the work warrants one.

## Link work from the Epic

Give every Epic dossier a top-level Markdown heading and one implementation block. A folder-level `epics/README.md` can serve as a guide. The examples below show an inline heading in a flat Epic, a path to independent work in its local system, and an external repository link.

```markdown
<!-- implementation-work:start -->
- SYS-001: [Prepare payment event](#prepare-payment-event)
- SYS-002: [Release notification change](../../../../systems/notifications/docs/work/payment-notification.md)
- SYS-003: [External system plan](https://example.com/change-plan)
<!-- implementation-work:end -->
```

Use registered system IDs. A fragment-only destination resolves to a plain heading in the Epic itself or an explicit anchor such as `<a name="prepare-payment-event"></a>`. Use an explicit anchor for formatted headings or links that must remain stable when a heading is renamed. A local link can also point to a Markdown companion beside a grouped Epic's README (such as `plan.md#prepare-payment-event`) or to the matching system's `docs/work/` record. Each independent work record appears once in the system view with links to all referring Epics. Use an authorized HTTPS link for work in an external system's repository. Keep an empty block until system work is identified.

A local system README stores `system_id` in frontmatter and has a generated **Work** section between `<!-- system-work:start -->` and `<!-- system-work:end -->`. An independently tracked system work file uses standard work-item metadata, including its `system_id`, and a top-level Markdown heading. From the repository root, run `python 0-agents/_core/sync-system-work.py` to refresh the links after changing Epics, system work, or system registrations. Run `python 0-agents/_core/sync-system-work.py --check` to verify them. Edit the Epic or system work record to correct a generated link. Read status and evidence at the source.

## Keep plans and evidence current

- Give every separately tracked item its own stable ID, owner, status, scope, and canonical link. Use `parent_id` for decomposition and `related_ids` for a shared dependency when recording traceability, following the core metadata contract.
- Update the status in the owning record. Keep paths stable across status changes. Product acceptance is recorded in the Epic; technical completion is recorded where the work was planned and verified.
- Register active work in the [cross-domain registry](../../8-governance/work-items-registry.md). The offering backlog owns priority and navigation, and the generated system work lists provide navigation by system.
- Record dated verification and deployment evidence via [task checkpoints](../_core/task-checkpoints.md); update the applicable snapshot and changelog. Archive superseded content with a pointer when justified by the owning document lifecycle.

## Role handoff

| Role | What to pass forward |
|---|---|
| Product strategist | Epic link, applicable requirements, Slice IDs and product acceptance criteria. Backlog carries priority and navigation. |
| System architect or delivery lead | Owning plan section or work-record links, affected system IDs, dependencies and the verification each owner must perform. The delivery lead owns engagement acceptance. |
| Implementer | Updated owning record and task evidence. Refresh the affected system Work blocks after changes to their inputs. |
| Reviewer or docs guardian | Verify both entry points resolve to the intended record. Run the read-only drift check when links changed, then distinguish technical completion from Epic or delivery acceptance. |
