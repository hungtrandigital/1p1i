# 7. Monitoring and Analytics

## Purpose

This section holds downstream observations, alerts, dashboards, and analyses across offerings, delivery projects, and software systems. It helps owners see what is happening and decide when to act. The owning domain keeps each metric definition and the process for responding to a finding.

## Boundary with operations

- [6-operations/](../6-operations/README.md) owns organization-wide operating processes, action registers, and the [incident response procedure](../6-operations/processes/incident-response.md).
- This section owns monitoring views and analysis. An alert or trend here links to the relevant owner and process; it does not duplicate the process.
- Commercial plans, campaign records, and funnel definitions stay in [4-commercial/](../4-commercial/README.md). System deployment procedures stay in [3-technical/3.3-devops/](../3-technical/3.3-devops/README.md) or the owning system.

## Views

- [System monitoring](system-monitoring/README.md) — health signals, logs, and alert views for owned systems.
- [Commercial analytics](commercial-analytics.md) — reporting across marketing, sales, partners, and offerings.

For a new reporting view, identify its owning offering, project, system, or function and link to the canonical metric definition. For a live incident, follow the [incident response procedure](../6-operations/processes/incident-response.md).

## Related sections

- [Commercial metrics](../4-commercial/performance/metrics-glossary.md) — shared funnel and acquisition definitions.
- [Campaign performance](../4-commercial/marketing/performance/registry.md) — campaign-level source records.
- [Infrastructure](../3-technical/3.1-system-foundation/infrastructure.md) — shared technical context.
- [Governance](../8-governance/README.md) — decisions, risks, and review records.
