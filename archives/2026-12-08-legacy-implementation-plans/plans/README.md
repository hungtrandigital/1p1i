# Implementation Plans

Historical guidance. See the [archive note](../README.md) for current routing.

## Overview

This directory contains all implementation plans for features, epics, fixes, and refactoring work. Plans are automatically created by agents during development and need to be actively managed to avoid clutter.

## Directory Structure

```
plans/
├── README.md                    # This file - Plans index and management
├── plan-overview.md             # High-level overview of all plans
├── plan.md                      # Current active plan (if single plan)
├── active/                      # Currently active plans
│   ├── [feature-name].md
│   └── [epic-name].md
├── epics/                       # Epic-specific plans
│   ├── [epic-name]/
│   │   ├── plan.md
│   │   └── [sub-feature].md
│   └── README.md                # Epic plans index
├── completed/                    # Completed plans (moved here after completion)
│   └── [YYYY-MM]/               # Organized by month
│       └── [feature-name].md
└── archived/                     # Archived plans (moved by docs-guardian)
    └── [YYYY-MM-DD]/
        └── [feature-name].md
```

## Plan Lifecycle

### 1. Active Plans
- **Location:** `plans/active/` or `plans/epics/[epic-name]/`
- **Status:** In progress, planned, or ready to start
- **Action:** Keep in active directory until completed

### 2. Completed Plans
- **Location:** `plans/completed/[YYYY-MM]/`
- **Status:** Implementation finished
- **Action:** Move to completed after implementation is done
- **Retention:** Keep for reference, archive after 3 months

### 3. Archived Plans
- **Location:** `plans/archived/[YYYY-MM-DD]/`
- **Status:** Old, superseded, or no longer relevant
- **Action:** Moved by @docs-guardian during cleanup

## Plan Index

### Active Plans

| Plan Name | Type | Status | Priority | Created | Last Updated | Offer ID | Project ID | System ID |
|-----------|------|--------|----------|---------|--------------|----------|------------|-----------|
| *[No active plans yet]* | - | - | - | - | - | - | - | - |

### Completed Plans (Last 3 Months)

| Plan Name | Type | Completed | Offer ID | Project ID | System ID | Link |
|-----------|------|-----------|----------|------------|-----------|------|
| *[No completed plans yet]* | - | - | - | - | - | - |

## Plan Management Rules

### Work-Item Traceability (MANDATORY)

**All plans MUST follow the Work-Item Traceability System:**
- **Read:** [work-item-traceability.md](../../../0-agents/_core/work-item-traceability.md) — Complete glossary, ID schema, metadata requirements
- **Reference:** [work-items-registry.md](../../../8-governance/work-items-registry.md) — Cross-domain index of active work

**Every plan MUST include YAML frontmatter with mandatory metadata. Include only the scope IDs that apply; at least one scope ID, a real `parent_id`, or `scope: portfolio` is required.**

```yaml
---
id: CODE-TASK-001                       # Unique work-item ID (see traceability rules)
title: "Human-readable title"
type: task
domain: code
status: planned
parent_id: -                            # Use a real parent work-item ID when one exists
system_id: SYS-###                      # Include when this work changes a system
related_ids: []                         # Cross-domain links when applicable
created: YYYY-MM-DD
updated: YYYY-MM-DD
priority: high | medium | low
owner: @agent-name or @human-name
phases: [ideas, plan, code, review]     # Which modes passed through? (order matters)
folder: systems/<system-slug>/          # Stable folder slug; system_id above is the immutable ID
related_domain_docs: []                # Link relevant live domain docs when applicable
---
```

**Benefits of metadata:**
- **Traceability:** Navigate from a change to its owning offering, delivery project, system, and related work
- **Phase tracking:** See which modes a work item passed through (ideas → plan → code → review)
- **History:** When viewing a product epic, related bugs and slices remain visible via `related_ids`
- **Cross-domain:** Service delivery, sales, partner, product, and code work can be linked without inventing a product epic

**After creating/updating a plan:**
- [ ] Update [work-items-registry.md](../../../8-governance/work-items-registry.md) for this work item
- [ ] If a product epic, add it to the owning `2-offerings/products/<offer-slug>/backlog.md`
- [ ] Update [progress.md](../../../3-technical/3.2-implementation/status/progress.md) for code or product delivery

### Creating Plans

**When to Create:**
- New feature implementation
- Bug fix requiring planning
- Refactoring work
- Epic breakdown

**Naming Convention:**
- **Feature plans:** `[feature-name].md` (kebab-case)
- **Fix plans:** `fix-[issue-name].md`
- **Refactoring plans:** `refactor-[area].md`
- **Epic plans:** `epics/[epic-name]/plan.md`



### Updating Plans

**When to Update:**
- Progress made on implementation
- Requirements changed
- Status changed (active → completed)
- Priority changed

**Action:** Update plan file and update index in this README

### Completing Plans

**When to Complete:**
- Implementation is finished
- All tasks in plan are done
- Code is reviewed and merged

**Action:**
1. Update plan status to "completed"
2. Add completion date
3. Move to `plans/completed/[YYYY-MM]/`
4. Update index in this README
5. Update `plan-overview.md` if needed

### Archiving Plans

**When to Archive:**
- Plan is older than 3 months (completed)
- Plan is superseded by new plan
- Plan is no longer relevant

**Action:** @docs-guardian will archive during cleanup

## Plan Organization

### By Status
- **Active:** `plans/active/` - Currently being worked on
- **Completed:** `plans/completed/[YYYY-MM]/` - Finished plans
- **Archived:** `plans/archived/[YYYY-MM-DD]/` - Old plans

### By Type
- **Features:** `plans/active/[feature-name].md`
- **Fixes:** `plans/active/fix-[issue-name].md`
- **Refactoring:** `plans/active/refactor-[area].md`
- **Epics:** `plans/epics/[epic-name]/`

### By Epic
- Epic plans in `plans/epics/[epic-name]/`
- Related feature plans reference epic in metadata
- Epic README tracks all related plans

## Plan Index Maintenance

### Automatic Updates

**Agents should:**
1. **When creating plan:** Add entry to Active Plans table
2. **When updating plan:** Update Last Updated date
3. **When completing plan:** Move to Completed Plans table
4. **When archiving plan:** Remove from index (handled by @docs-guardian)

### Manual Updates

**Project Manager should:**
- Review index monthly
- Archive old completed plans
- Update priorities
- Consolidate related plans

## Search & Discovery

### Finding Plans

**By Status:**
- Active plans: `plans/active/`
- Completed plans: `plans/completed/`
- Epic plans: `plans/epics/`

**By Feature:**
- Search in `plans/active/[feature-name].md`
- Check epic directory if part of epic

**By System:**
- Check plan metadata for `system_id`
- Search by system name in index table

**By Date:**
- Active: Check Last Updated in index
- Completed: Check Completed date in index
- Archived: Check archive date in directory name

## Best Practices

### For Agents

1. **Always add metadata** to plans (status, type, priority, dates)
2. **Update index** when creating/updating/completing plans
3. **Link to requirements** in plan metadata
4. **Reference epic** if plan is part of epic
5. **Move to completed** when implementation is done

### For Project Managers

1. **Review index weekly** to track active plans
2. **Archive old plans monthly** (older than 3 months)
3. **Consolidate related plans** when possible
4. **Update priorities** based on business needs
5. **Track plan completion rate** for metrics

## Related Documents

- **[Plan Overview](plan-overview.md)** - High-level implementation overview
- **[Epic Plans](epics/README.md)** - Epic-specific plans index
- **[Progress Tracking](../../../3-technical/3.2-implementation/status/progress.md)** - Implementation progress
- **[History](../../../3-technical/3.2-implementation/history/README.md)** - Completed work history
- **[Plan Management Workflow](../../../0-agents/workflows/plan-management-workflow.md)** - Detailed workflow

---

**Last Updated:** [Auto-updated by agents]  
**Active Plans Count:** [Auto-calculated]  
**Completed Plans (Last 3 Months):** [Auto-calculated]
