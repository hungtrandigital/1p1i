# 6. Operations

## Purpose

This section contains the processes and action records for running the organization, including team structure, legal compliance, human resources, vendor management, and incident response. Monitoring views, alerts, dashboards, and analysis belong in [7-monitoring-and-analytics/](../7-monitoring-and-analytics/README.md). Keep metric definitions with the domain that owns them.

## Navigation

### Quick Links

- **[strategy.md](strategy.md)** - Organizational structure, culture, compliance, and vendor strategy (single source of truth)
- **[tracking/registry.md](tracking/registry.md)** - Active OPS-TASK-XXX initiatives and key metrics
- **[tracking/metrics-glossary.md](tracking/metrics-glossary.md)** - Definitions of all operational metrics
- **[history/changelog.md](history/changelog.md)** - Major org changes and policy updates
- **[templates/hiring-plan-template.md](templates/hiring-plan-template.md)** - Hiring plan template (copy for each initiative)
- **[templates/onboarding-checklist-template.md](templates/onboarding-checklist-template.md)** - New hire onboarding (copy per employee)
- **[templates/jd-template.md](templates/jd-template.md)** - Job description template (copy per role)
- **[team-structure.md](team/team-structure.md)** - Current organizational chart
- **[hr/](hr/)** - Compensation, time-off, code of conduct policies
- **[legal/](legal/)** - Legal documents, compliance, and regulatory requirements
- **[vendor-contracts/](vendor-contracts/)** - Vendor agreements, contracts, and supplier management
- **[processes/](processes/README.md)** - Organization-wide operating procedures, including [incident response](processes/incident-response.md)

---

## Lifecycle & Structure

**This Folder as Working Document:**
- `strategy.md` is the single source of truth for how we operate; updated quarterly (Q1, Q2, Q3, Q4)
- `tracking/registry.md` is the live list of initiatives and metrics; updated monthly
- `history/changelog.md` tracks major changes; entries added when they occur
- Templates in `templates/` are copied per use (hiring-plan-[role]-[YYYY-MM].md, onboarding-[employee]-[YYYY-MM-DD].md, jd-[role]-[YYYY-MM].md)

**Versioning & Archival:**
- Completed hiring plans and onboardings archived to `archives/` with hiring summary or employee success metrics
- Quarterly snapshots of `strategy.md`, `tracking/registry.md`, and `history/changelog.md` archived to `archives/YYYY-QX/` (e.g., `archives/2025-Q4/ops-strategy-snapshot.md`)
- Keeps active folder lightweight; preserves history for reference

**Scale Rules:**
- **Active Initiatives:** Keep ≤10 active operational initiatives (hiring, legal, vendor, culture, process)
- **Parking Lot:** Use parking lot section in `strategy.md` for paused/shelved work; review monthly
- **Hiring Cadence:** Groom open roles weekly; resequence by priority monthly; archive completed hires quarterly
- **Vendor review:** Record approved suppliers and choose a review schedule appropriate to the project.
- **Metrics Update:** Review key metrics monthly in `tracking/registry.md`; archive actual vs. target snapshot quarterly

---
## Action Tracking and Metric Definitions

**Action registry and operational metrics:**
- `tracking/registry.md` — Active initiatives (OPS-TASK-XXX), headcount metrics, hiring pipeline, vendor status
- `tracking/metrics-glossary.md` — Definitions for turnover, time-to-hire, cost-per-hire, burn, compliance status, vendor count
- Treat any example benchmark as context for the relevant offering or project, not as a portfolio-wide target.

**Work Item Assignment:**
- OPS-TASK-XXX: Operational initiatives (hiring, legal, vendor, culture, process)
- Set `offer_id`, `project_id`, or `system_id` when applicable; use `scope: portfolio` for shared operations. Set `parent_id` only when there is a real parent work item.
- Link related commercial, finance, and delivery items in the [cross-domain registry](../8-governance/work-items-registry.md).

**Workflow:**
1. **Quarterly Strategy Update** — Review `strategy.md`; define next 12 months hiring, culture, compliance, infrastructure goals
2. **Monthly Registry Review** — Update `tracking/registry.md` with active initiatives + latest metrics; review Parking Lot
3. **Weekly Hiring Groom** — Review candidate pipeline; update hiring plans; prioritize open roles
4. **Monthly Manager Calibration** — Performance discussions, compensation, promotions
5. **Compliance review** — Check obligations and dates recorded in the project's approved policies and contracts.

## Related Sections

- **[2-offerings/](../2-offerings/README.md)** - Product and service definitions affecting operations
- **[3-technical/](../3-technical/README.md)** - Technical team organization; syncs on hiring + capacity planning
- **[4-commercial/](../4-commercial/README.md)** - Marketing, sales, and partner programs requiring operations support
- **[delivery/](../delivery/README.md)** - Specific project delivery and acceptance processes
- **[5-financing/](../5-financing/README.md)** - Budget and financial planning; headcount burn, payroll, hiring cost
- **[7-monitoring-and-analytics/](../7-monitoring-and-analytics/README.md)** - Downstream observations, alerts, dashboards, and analysis
- **[8-governance/](../8-governance/README.md)** - Governance, decisions, and risk management; decisions logged in decision-log.md

---

*This section ensures smooth day-to-day operations and organizational management.*

