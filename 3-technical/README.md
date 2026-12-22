# 3. Technical

## Purpose

This section contains **technical documentation only** - architecture, design standards, implementation plans, and DevOps configuration. 

**Software systems owned in this repository keep their source in [systems/](../systems/README.md).** A delivery project can use an existing system, link to an external code repository, or have no owned code.

The [offering catalog](../2-offerings/README.md) defines what is sold; [delivery projects](../delivery/projects/README.md) define particular engagements. Neither is represented by creating a system folder.

## Navigation

### Main Sections

- **[3.1 System Foundation](3.1-system-foundation/)** - Infrastructure, architecture, and design standards
- **[3.2 Implementation](3.2-implementation/README.md)** - Plan navigation, progress, and implementation evidence
- **[3.3 DevOps](3.3-devops/README.md)** - DevOps configuration and deployment (template)

## Documentation Mapping

### Cross-System Documentation (This Section)
Technical documentation in `3-technical/` applies to:
- **All systems** (infrastructure, design standards, coding standards)
- **System relationships** (system overview, cross-system API contracts, domain model)
- **Shared technical concerns** (DevOps, coding standards, and implementation plans)

### System-Specific Documentation
Documentation for individual systems is in `systems/[system-name]/docs/`:
- System-specific architecture
- System-specific API contracts
- System-specific deployment instructions

### Mapping Rules
- **Cross-system concerns** → `3-technical/`
- **System-specific concerns** → `systems/[system-name]/docs/`
- **System overview** → `3-technical/3.1-system-foundation/architecture/system-overview.md` must map to all systems in `systems/`

## Workflow

1. **Design System** - Start with [3.1-system-foundation/](3.1-system-foundation/) for architecture
2. **Plan Implementation** - Open the [owning Epic, system, or project](3.2-implementation/README.md#find-the-implementation-plan)
3. **Track Progress** - Monitor status in [3.2-implementation/status/](3.2-implementation/status/)
4. **Implement** - Write code in [systems/](../systems/README.md)
5. **Deploy** - Configure DevOps in [3.3-devops/](3.3-devops/)

## Related Sections

- **[systems/](../systems/README.md)** - Source code for all software systems (single or multi-system)
- **[2-offerings/](../2-offerings/README.md)** - Product requirements and service specifications that may inform technical work
- **[delivery/](../delivery/README.md)** - Project scopes and acceptance criteria for technical delivery
- **[7-monitoring-and-analytics/](../7-monitoring-and-analytics/README.md)** - Post-deployment system health and reporting
- **[Incident response](../6-operations/processes/incident-response.md)** - Operational response procedure for alerts and reported incidents

## System Overview

For projects with multiple systems, see:
- **[systems/README.md](../systems/README.md)** - Source code organization
- **[3.1-system-foundation/architecture/system-overview.md](3.1-system-foundation/architecture/system-overview.md)** - Overview of all systems and their relationships

---

*This section contains shared technical documentation. Keep system-specific details with the system or linked external repository.*
