# Systems

This directory holds **software source code** owned in this repository. A system is a technical asset with a stable `SYS-###` ID. It may support several `OFF-###` offerings and `PRJ-###` delivery projects. A service offering or client project does not need its own system.

The word “services” in `systems/shared/services/` means shared **software services**. Services sold to customers are defined in [2-offerings/services/](../2-offerings/services/README.md).

## Systems index

Add one row per real software system. `TEMPLATE-SYSTEM/` is starter material, not a live system.

| System ID | Name | Purpose | Code location or external repo | Offer IDs | Project IDs |
|---|---|---|---|---|---|

No live software system is registered yet.

## Directory structure

```text
systems/
├── README.md
├── shared/                 # code shared by several systems
│   ├── libraries/
│   ├── packages/
│   └── services/           # technical services, not commercial offerings
├── TEMPLATE-SYSTEM/        # starter documentation
└── <system-slug>/          # owned software source, when applicable
    ├── README.md
    ├── docs/
    ├── frontend/           # if applicable
    ├── backend/            # if applicable
    ├── tests/
    └── db/                 # if applicable
```

## Documentation mapping

- Cross-system architecture and standards: [3-technical/](../3-technical/README.md), especially the [system overview](../3-technical/3.1-system-foundation/architecture/system-overview.md).
- System-specific architecture, API contracts, setup, and deployment: `systems/<system-slug>/docs/` and its README.
- Independently owned system work: `systems/<system-slug>/docs/work/<slug>.md`. Open the system README's Work section to reach these records and work coordinated inside product Epics.
- Product and service definitions: [2-offerings/](../2-offerings/README.md).
- A specific client or internal delivery commitment: [delivery/projects/](../delivery/projects/README.md).
- Shared source code: [systems/shared/](shared/README.md).

## Adding a system

1. Confirm that new owned software source is required. Do not create a system merely to represent an offering or project.
2. Assign an immutable `SYS-###` ID in metadata and the index plus a stable descriptive kebab-case folder slug; follow the [system creation workflow](../0-agents/workflows/system-creation-workflow.md).
3. Start from [TEMPLATE-SYSTEM/](TEMPLATE-SYSTEM/README.md) when the code lives here.
4. Add the system to the index above and update the [cross-system overview](../3-technical/3.1-system-foundation/architecture/system-overview.md).
5. Link its `SYS-###` ID from relevant offerings and delivery projects.

If a separately managed repository owns the code, record its approved repository link in the systems index and keep its detailed implementation there. Do not duplicate its source code in this hub.

## Refresh system Work sections

Keep the `system_id` frontmatter and Work markers from the local system template. From the repository root, run:

```text
python 0-agents/_core/sync-system-work.py
python 0-agents/_core/sync-system-work.py --check
```

The first command refreshes local README Work blocks from authored Epic links and canonical system work files. The second checks for drift without editing files. Write work in the source records. See the [plan workflow](../0-agents/workflows/plan-management-workflow.md) for the link format and the [system work template](../shared/templates/system-work-template.md) for independent work.
