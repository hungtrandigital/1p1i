# Product Epic ID Assignment

[Work-item traceability](work-item-traceability.md) defines the ID contract. `PRD-EPIC` sequences are unique across the repository's product offerings.

1. Inspect existing canonical Epic dossiers under `2-offerings/products/*/epics/`, the [work-item registry](../../8-governance/work-items-registry.md), and retired Epic evidence to account for previously assigned IDs.
2. Choose the next sequence after the highest assigned ID. Check uniqueness again before landing concurrent changes.
3. Record the ID in the Epic dossier's metadata. Add the prioritized link in the product backlog and register the active work. Use the same ID when linking to that Epic later.
4. If work is planned within the Epic, add it to the existing dossier. For a separate work item, assign its own domain ID and record the existing Epic ID as a parent or dependency where applicable. Follow the [plan workflow](../workflows/plan-management-workflow.md).

For a local check, search the Epic paths and governance registry.

```text
rg -n --glob 'epics/**' --glob '**/epics/**' 'PRD-EPIC-[0-9]+' 2-offerings/products/
rg -n 'PRD-EPIC-[0-9]+' 8-governance/work-items-registry.md
```

An ID may appear in multiple links. It has one canonical Epic dossier.

