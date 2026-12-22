# Commercial Workflow

Use this workflow for offer-level go-to-market planning, marketing execution, direct sales, and the partner network. `role-commercial-lead` coordinates the commercial model; `role-marketing-expert` owns campaign execution. A specific accepted engagement moves to `role-delivery-lead`.

## 1. Establish scope

- Read `shared/context/current-scope.md` and the relevant product or service overview in `2-offerings/`.
- Identify `offer_id` for an offer-specific initiative. Use `scope: portfolio` for genuinely shared sales or partner practices.
- Check the existing offer-level plan in `4-commercial/offers/<offer-slug>/go-to-market.md` and avoid a duplicate strategy.

## 2. Define the commercial path

- State target customer and buyer, value proposition, packaging, qualification, direct and partner channels, sales handoff, and measurable outcomes.
- Place the repeatable product or service definition in `2-offerings/`; place its commercial approach in `4-commercial/offers/<offer-slug>/`.
- Place shared marketing campaign practice in `4-commercial/marketing/`, sales process and templates in `4-commercial/sales/`, and partner program rules and enablement in `4-commercial/partners/`.
- Use `4-commercial/performance/metrics-glossary.md` for shared funnel definitions. Financial projections and margins belong in `5-financing/`; legal agreements belong in `6-operations/legal/` or an authorized contract system.

## 3. Execute and hand off

- Marketing tasks use `MKT` IDs, sales tasks `SAL`, and partner tasks `PAR`; record `offer_id` or `scope: portfolio` and register active work in `8-governance/work-items-registry.md`.
- A qualified opportunity can reference the relevant offerings. Once a delivery scope is accepted, create or link a `delivery/projects/<project-slug>/` record with a `project_id`, owner, deliverables, and acceptance criteria.
- `role-delivery-lead` owns project execution and coordinates any relevant `system_id`. Do not create a new system directory merely because a client project starts.
- Keep CRM records and signed agreements in their authorized systems when applicable; repository documents reference them without duplicating confidential details.

## 4. Review

Check that offering claims match delivery capability, campaign and sales metrics use shared definitions, partner terms have an owner, handoff conditions are explicit, and links and IDs resolve. Update `8-governance/changelog.md` for repository changes.
