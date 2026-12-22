# System Creation Workflow

## Overview

This document defines the workflow for creating new **software systems** in the `systems/` directory, including who decides system names and when directories are created. An offering or delivery project is not a system. A service deployment that uses an existing platform does not create a new system directory; record it in `delivery/projects/<project-slug>/` and link the existing system.

## Decision Authority

### System Name Decision

**Primary Decision Maker:** **Human** (Product Owner/Stakeholder)

**Agent Support:**
- **@product-strategist** - Recommends system names based on product requirements
- **@delivery-lead** - States when a project needs new owned software rather than deployment of an existing platform
- **@system-architecture** - Validates technical naming conventions and system boundaries

### When System Name is Decided

1. **During Product Planning Phase** (Plan Mode)
   - When product requirements indicate need for new system
   - When product strategist identifies system boundaries
   - Documented in the owning product Epic and any linked PRD

2. **During Architecture Phase** (Plan Mode)
   - When system architect designs system boundaries
   - Documented in `3-technical/3.1-system-foundation/architecture/system-overview.md`

3. **During Delivery Planning**
   - When `delivery/projects/<project-slug>/` scope calls for a new software asset
   - Document the project-to-system relationship without putting project records in `systems/`

4. **Explicitly by Human**
   - Human can specify the system name in the relevant offering or project scope
   - Human can specify during chat conversation

## Workflow: Creating a New System

### Step 1: Identify Need for New System

**Triggered by:**
- Product requirements indicate new system needed
- Delivery scope and architecture show new source code is required, rather than configuration or deployment of an existing system
- Architecture design identifies new system boundary
- Human explicitly requests new system

**Agent:** @product-strategist, @delivery-lead, or @system-architecture as relevant

**Action:**
- Identify that a new system is needed
- Propose system name (if not specified by human)
- Document in requirements or architecture docs

### Step 2: System Name Decision

**Decision Process:**

#### Option A: Human Specifies Name
- Human provides system name in:
  - the relevant offering or project scope
  - Chat conversation
  - Product requirements

**Action:** Use human-specified name

#### Option B: Agent Recommends Name
- @product-strategist or @system-architecture proposes name
- **MUST ask human for approval** before creating directory

**Naming Guidelines:**
- Use kebab-case: `web-app`, `mobile-app`, `admin-dashboard`
- Be descriptive: `api-gateway`, `auth-service`, `notification-service`
- Avoid generic names: `app`, `system`, `backend` (too vague)

**Action:** 
```markdown
@human — SYSTEM NAME PROPOSAL

**Proposed System Name:** `web-app`
**Reasoning:** [Why this name]
**Alternative Options:** `customer-portal`, `main-app`

Please confirm or provide alternative name.
```

### Step 3: Create System Directory

**Who Creates:** 
- **@system-architecture** (during authorized system setup) OR
- **@fullstack-engineer** (when starting implementation) OR
- **@boost** (during project initialization)

**When to Create:**
- After the system name and scope are confirmed, the applicable plan is ready, and creation is authorized. Follow the [mode boundaries](mode-boundaries.md); confirmation of a name or completion of a plan does not authorize creation by itself.
- For product-driven systems, plan the relevant Epic, requirements or PRD, and delivery Slices before creating the system. For engagement-specific or internal technical systems, use the owning delivery or technical plan.
- Before writing code for the system
- In an authorized implementation or delivery phase

**Action:**
1. Create directory: `systems/<system-slug>/` only for a distinct software system and assign a stable `system_id`
2. Copy the template from `systems/TEMPLATE-SYSTEM/`. Set `system_id` in the README frontmatter and retain the generated **Work** markers.
3. Create initial structure:
   ```
   systems/<system-slug>/
   ├── README.md
   ├── docs/
   │   ├── architecture.md
   │   └── api-contracts.md
   ├── frontend/ (if applicable)
   ├── backend/ (if applicable)
   ├── tests/
   └── db/ (if applicable)
   ```

### Step 4: Update Documentation

**Agent:** @system-architecture or @docs-guardian

**Action:**
1. Update `systems/README.md` - Add system to Systems List
2. Update `3-technical/3.1-system-foundation/architecture/system-overview.md` when a shared architectural relationship changes
3. Create system-specific architecture docs in `systems/<system-slug>/docs/`
4. Refresh and verify the README work links using the [plan workflow](plan-management-workflow.md).

## Examples

### Example 1: Human Specifies Name

**Scenario:** Human says "I need a web application called 'customer-portal'"

**Workflow:**
1. Human specifies: `customer-portal` in chat or the relevant offering/project scope
2. @system-architecture creates `systems/customer-portal/` directory
3. @system-architecture updates system overview docs
4. @fullstack-engineer implements in `systems/customer-portal/`

### Example 2: Agent Recommends Name

**Scenario:** Product requirements indicate need for mobile app, but no name specified

**Workflow:**
1. @product-strategist analyzes requirements
2. @product-strategist proposes: `mobile-app` or `ios-app` + `android-app`
3. @product-strategist asks human: "Should this be `mobile-app` (shared code) or separate `ios-app` and `android-app`?"
4. Human confirms: `mobile-app`
5. @system-architecture creates `systems/mobile-app/` directory
6. Continue with implementation

### Example 3: Architecture Phase

**Scenario:** System architect identifies need for API gateway

**Workflow:**
1. @system-architecture designs architecture
2. Identifies need for API gateway system
3. @system-architecture proposes name: `api-gateway`
4. @system-architecture asks human for confirmation
5. Once the plan is ready and system setup is authorized, @system-architecture creates `systems/api-gateway/`
6. @system-architecture documents the gateway in `systems/api-gateway/docs/architecture.md` and links it from `systems/api-gateway/README.md`

## Naming Conventions

### System Names Must:
- ✅ Use **kebab-case**: `web-app`, `mobile-app`, `admin-dashboard`
- ✅ Be **descriptive**: `auth-service`, `notification-service`, `payment-gateway`
- ✅ Be **unique**: No duplicate names in `systems/`
- ✅ Follow **domain language**: Use business/domain terms when appropriate

### System Names Should NOT:
- ❌ Use generic names: `app`, `system`, `backend`, `frontend`
- ❌ Use camelCase: `webApp` (use `web-app`)
- ❌ Use PascalCase: `WebApp` (use `web-app`)
- ❌ Use spaces: `web app` (use `web-app`)
- ❌ Use underscores: `web_app` (use `web-app`)

## Responsibilities Matrix

| Action | Primary Agent | When | Requires Human Approval |
|--------|--------------|------|------------------------|
| **Propose system name** | @product-strategist or @system-architecture | During planning/architecture | ✅ Yes |
| **Confirm system name** | Human | Always | N/A |
| **Create system directory** | @system-architecture or @fullstack-engineer | After scope, name and applicable plan are ready | Included in authorized implementation or delivery |
| **Update system docs** | @system-architecture or @docs-guardian | After directory created | ❌ No |
| **Initialize system structure** | @system-architecture or @fullstack-engineer | After directory created | ❌ No |

## Escalation

**When to Escalate to Human:**
- System name is unclear or ambiguous
- Multiple systems might be needed vs. one system
- Naming conflicts with existing systems
- System boundaries are unclear

**Escalation Format:**
```markdown
@human — SYSTEM CREATION DECISION REQUIRED

**Context:** [Why system is needed]
**Proposed Name:** `[name]`
**Alternative Options:** 
- `[option-1]` - [reasoning]
- `[option-2]` - [reasoning]

**Question:** [Specific question for human]

Please provide:
1. Confirmed system name
2. Any constraints or preferences
```

## Integration with Existing Workflows

### Product Strategist Workflow
- When writing requirements, identify if new system is needed
- Propose system name in requirements document
- Ask human for confirmation before proceeding

### System Architect Workflow
- When designing architecture, identify system boundaries
- Propose system names for each system
- Create system directories once the name and scope are confirmed, the applicable plan is ready, and setup is authorized
- Document cross-system relationships in `3-technical/3.1-system-foundation/architecture/system-overview.md` and system-specific design in `systems/<system-slug>/docs/`

### Fullstack Engineer Workflow
- When starting implementation, check if system directory exists
- If not exists, ask @system-architecture to create it
- Implement code in `systems/<system-slug>/`

## Checklist: Creating a New System

- [ ] System need identified (by product strategist or system architect)
- [ ] System name proposed (by agent) or specified (by human)
- [ ] Human confirms system name
- [ ] Applicable plan is ready and system setup is authorized
- [ ] System directory created: `systems/<system-slug>/`
- [ ] Template structure copied from `systems/TEMPLATE-SYSTEM/`
- [ ] `systems/README.md` updated with new system
- [ ] `3-technical/3.1-system-foundation/architecture/system-overview.md` updated when shared relationships change
- [ ] System-specific docs created in `systems/<system-slug>/docs/`
- [ ] README has the assigned `system_id` and generated work links are current
- [ ] Ready for implementation

## Related Documents

- **[Product Strategist Agent](../agents/product-strategist.md)** - Product requirements and system identification
- **[System Architecture Agent](../agents/system-architecture.md)** - Architecture design and system boundaries
- **[Fullstack Engineer Agent](../agents/fullstack-engineer.md)** - Implementation in systems
- **[Systems README](../../systems/README.md)** - Systems directory structure
- **[System Overview](../../3-technical/3.1-system-foundation/architecture/system-overview.md)** - Multi-system architecture

---

**Remember:** A system directory represents owned software, not an offering or a client project. Use a stable descriptive kebab-case slug for its folder and a `SYS-###` metadata ID. Honor a name already specified or approved by the user; clarify only an unresolved boundary or materially ambiguous name before creating a new system.
