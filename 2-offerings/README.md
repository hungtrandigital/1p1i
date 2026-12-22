# Offerings

An offering is a product or service that can be proposed and sold repeatedly. It has a stable `OFF-###` ID and an accountable owner.

| Type | Canonical location | Required definition |
|---|---|---|
| Product | [products/](products/README.md) | Overview, prioritized backlog, Epic records, requirements, measures, and linked systems |
| Service | [services/](services/README.md) | Promise, scope, deliverables, delivery model, and acceptance |

## Offering registry

Add one row per approved offering. Templates and examples are never live offerings.

| Offer ID | Name | Type | Status | Owner | Definition | Commercial plan |
|---|---|---|---|---|---|---|

## Creation rules

1. Confirm repeatability, owner, and scope before assigning an ID.
2. Use the [product template](templates/product/README.md) or [service template](templates/service/README.md).
3. Use a stable descriptive kebab-case slug.
4. Add the offering to the registry and link its commercial plan.
5. Link delivery projects and systems by ID; do not merge their responsibilities into the offering record.
