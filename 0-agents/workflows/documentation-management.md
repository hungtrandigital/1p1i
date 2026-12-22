# Documentation Management and Archiving

This policy keeps one current source of truth **per scope**. A product, service, delivery project, and system may each have their own overview. `0-agents/_core/file-placement-guide.md` defines placement; `INDEX.md` maps the repository.

## Update before creating

- Identify the `offer_id`, `project_id`, `system_id`, or portfolio-wide scope and update its current document when one exists.
- Keep repeatable offering definitions separate from project-specific delivery records.
- Use `2-offerings/templates/`, `4-commercial/offers/template/go-to-market.md`, and `delivery/templates/` as starting points; templates are not current records.
- Link to canonical records rather than copying them. Do not move source code or client project artifacts into an unrelated product or system folder.

## Active records and history

| Record | Current home | Completion or history |
|---|---|---|
| Early idea or research | `1-ideas/` | Link to the resulting offering, project, or decision; archive superseded detail when appropriate |
| Product or service definition | `2-offerings/products/<offer-slug>/` or `2-offerings/services/<offer-slug>/` | Maintain while offered; archive only when retired and preserve a pointer |
| Offer-level GTM | `4-commercial/offers/<offer-slug>/go-to-market.md` | Maintain while active; archive dated snapshots or retired offers |
| Marketing campaign | `4-commercial/marketing/` | Archive concluded campaign assets with outcomes; retain links from the offer plan and registry |
| Sales and partner playbook | `4-commercial/sales/` or `4-commercial/partners/` | Keep current version, archive superseded guidance with effective dates |
| Delivery project | `delivery/projects/<project-slug>/` or linked project repo | Preserve completion and acceptance records; archive by project when closed |
| System docs and source | `systems/<system-slug>/` | Follow the system lifecycle; do not archive an active system because one client project closed |
| Shared operating procedure and incident response | `6-operations/processes/` | Keep current response steps and link dated incident evidence rather than copying it into the procedure |
| Cross-domain monitoring and analytics view | `7-monitoring-and-analytics/` | Keep current dashboards and analyses; link metric definitions and follow-up work in their owning domains |
| Product Epic dossier | `2-offerings/products/<offer-slug>/epics/` | Keep scope, Slice acceptance, links and coordinated implementation together. Backlog links to the dossier. |
| Technical implementation plan | Owning Epic, system `docs/work/`, delivery project, or shared implementation area as applicable | Update status at the same path. Follow the [plan workflow](plan-management-workflow.md). |
| Cross-domain work index | `8-governance/work-items-registry.md` | Update status and canonical links; never use it as the only copy of project detail |

Words such as “draft,” “initial,” or “v1” are not sufficient evidence that a document is obsolete. Confirm its owner, current use, and replacement before archiving. Do not delete a document merely because another scope has a similar name.

## Moves and renames

1. Consult `INDEX.md` and the placement guide. Record the old-to-new path mapping before a substantial move.
2. Preserve existing content and user edits. Check path boundaries before recursive moves.
3. Update links in affected READMEs, modes, workflows, role contracts, templates, registries, and active documents in the same change.
4. Update `INDEX.md` for structural changes and `8-governance/changelog.md` for repository changes. Update implementation progress only for code or product delivery.
5. Run a path/link check and inspect the diff. If a link cannot be repaired because the destination is external or unavailable, leave an explicit pointer and report it.

An archive preserves history and points readers to the current record. A separate client repository can remain the canonical source for its project; this portfolio repository stores a stable reference rather than a duplicate.
