# Refactor Mode

## Purpose

**Refactor Mode** adapts an existing repository to the shared workflow and records approved structural migrations. It analyzes the current structure, maps old paths to canonical scopes, and keeps agents and links aligned with the result. Major renames require a concrete mapping and user authorization; a previously approved mapping counts.

## When to Use

Use Refactor Mode when:
- ✅ You have an existing repository or scaffold whose organization needs adoption or an approved migration
- ✅ You want to **adopt the shared project process** or implement a user-approved structural change
- ✅ You want to **gradually improve** organization and documentation
- ✅ You want to **preserve your current structure** as much as possible
- ✅ You want agents to **work with your existing folders** instead of forcing new structure

## Key Principles

1. **Respect Existing Work** - Preserve user edits and content during moves
2. **Map, Don't Replace** - Map the current structure to shared workflow concepts
3. **Adapt Agents** - Update agents to work with your structure
4. **Controlled Improvement** - Apply approved moves with a path map and verification
5. **Documentation First** - Add missing documentation without moving code

## Workflow

### Step 1: Analyze Current Project

**Agent:** @refactor-agent

**Actions:**
1. Scan project directory structure
2. Identify existing folders and their purposes
3. Detect naming conventions
4. Find existing documentation
5. Identify source code locations
6. Map the current structure to shared workflow concepts

**Output:**
- Current structure analysis
- Naming convention detection
- Documentation gaps
- Source code organization

### Step 2: Define Current Structure & Naming Conventions

**Agent:** @refactor-agent

**Actions:**
1. Document current folder structure
2. Document naming conventions (kebab-case, camelCase, etc.)
3. Identify patterns (e.g., `docs/`, `src/`, `app/`, etc.)
4. Map to shared workflow concepts:
   - Ideas → `1-ideas/` or current location
   - Product → `2-offerings/` or current location
   - Service offerings → `2-offerings/services/` or current location
   - Delivery projects → `delivery/projects/` or linked external repositories
   - Technical docs → `3-technical/` or current location
   - Source code → `systems/` or current location
   - Commercial strategy → `4-commercial/`; marketing execution → `4-commercial/marketing/`
   - etc.

**Output:**
- Structure mapping document
- Naming convention document
- Current vs. shared-standard comparison

### Step 3: Create Refactoring Plan

**Agent:** @refactor-agent

**Location:** `refactoring/plan.md`

**Plan Format:**
```markdown
# Refactoring Plan

## Structure Mapping

| Part | Objective | Current Folder | Suggested Action | Priority |
|------|-----------|----------------|------------------|----------|
| Ideas | Store and analyze ideas | `not-available` | Create `1-ideas/` | High |
| Technical Docs | Technical documentation | `docs/technical/` | Keep, update agents to work here | Medium |
| Source Code | Source code storage | `flat with backend/, frontend/, app/` | Human decision - recommend `systems/` or keep current | High |
| Product | Product requirements | `requirements/` | Map by offering into `2-offerings/products/` or keep | Medium |
| Service | Repeatable service definition | `not-available` | Map to `2-offerings/services/` | Medium |
| Delivery | Client or internal engagement | `not-available` | Map to `delivery/projects/` or link separate repo | Medium |
| Commercial | GTM, marketing, sales, partners | `not-available` | Map to `4-commercial/` | Medium |

## Naming Conventions

- **Current:** camelCase for files
- **Shared Standard:** kebab-case
- **Action:** Keep current, update agents to accept both

## Documentation Gaps

- [ ] Missing `README.md` in root
- [ ] Missing `INDEX.md`
- [ ] Missing product overview
- [ ] Missing technical architecture docs

## Agent Adaptations Required

- Update @fullstack-engineer to work with `backend/`, `frontend/`, `app/` structure
- Update @docs-guardian to check `docs/technical/` instead of `3-technical/`
- Update @product-strategist to work with `requirements/` folder
```

**Output:**
- `refactoring/plan.md` with detailed mapping
- Priority-based action items
- Agent adaptation requirements

### Step 4: Review and Confirm Structure When Needed

**Agent:** @refactor-agent + Human

**Actions:**
1. Use the user's existing approval when it covers the specific mapping; otherwise present the plan for confirmation.
2. When confirmation is still needed, resolve:
   - Structure mapping
   - Naming conventions to keep
   - Folders to create
   - Folders to keep as-is
3. Document the approved mapping and decisions before moving files.

**Output:**
- Confirmed structure mapping
- Approved refactoring plan

### Step 5: Update Agents, Flows, Global Rules, and Core Files

**Agent:** @refactor-agent

**Actions:**
1. **Update Core Files in `0-agents/_core/`:**
   - Update `file-placement-guide.md` - Map shared-standard paths to current project paths
   - Update `global-rules.md` - Add project-specific rules and path rules
   - Update `hpo.md` - Update all output paths in HPO table
   
2. **Update All Agent Files:**
   - Scan and update all files in `0-agents/agents/`
   - Update path references to match current structure
   - Update the canonical role contracts in `0-agents/agents/`; keep platform adapters thin
   
3. **Update All Mode Files:**
   - Scan and update all files in `0-agents/mode/`
   - Update output locations and path references
   
4. **Update All Workflow Files:**
   - Scan and update all files in `0-agents/workflows/`
   - Update path references and workflow steps
   
5. **Update Skills (if applicable):**
   - Scan `0-agents/agents/skills/` if it exists
   - Update any path references in skills

**Output:**
- Updated `0-agents/_core/file-placement-guide.md`
- Updated `0-agents/_core/global-rules.md`
- Updated `0-agents/_core/hpo.md`
- Updated all agent files
- Updated all mode files
- Updated all workflow files
- Updated canonical role contracts and any necessary platform adapters
- Updated skills (if applicable)

### Step 6: Develop Implementation Plan

**Agent:** @refactor-agent

**Actions:**
1. For a material multi-step migration, create a detailed implementation plan:
   - What to create (new folders, READMEs)
   - What to update:
     - Core files (`file-placement-guide.md`, `global-rules.md`, `hpo.md`)
     - All agent files
     - All mode files
     - All workflow files
     - Skills (if applicable)
   - What to keep (existing structure)
   - Timeline (if requested)
2. Prioritize actions:
   - Must-have (critical for agents to work):
     - Update core files first
     - Update critical agent paths
     - Update critical mode output locations
   - Should-have (improves organization):
     - Update remaining agents and modes
     - Update workflows
     - Fill documentation gaps
   - Nice-to-have (future improvements):
     - Standardize naming gradually
     - Optimize structure further

**Output:**
- `refactoring/implementation-plan.md` when a separate implementation plan is useful
- Detailed task breakdown with core files updates
- Priority matrix

### Step 7: Execute (Deliver Mode)

**Agent:** @fullstack-engineer, @docs-guardian

**Actions:**
1. **Update Core Files:**
   - Update `0-agents/_core/file-placement-guide.md` with current paths
   - Update `0-agents/_core/global-rules.md` with project-specific rules
   - Update `0-agents/_core/hpo.md` with current output paths
   
2. **Update All Agent Files:**
   - Update path references in all agent files
   - Update canonical role contracts in `0-agents/agents/`; adjust platform adapters only when needed
   
3. **Update All Mode Files:**
   - Update output locations in all mode files
   - Update path references
   
4. **Update All Workflow Files:**
   - Update path references in workflow files
   - Update workflow steps
   
5. **Create Missing Structure:**
   - Create missing folders and READMEs
   - Update `INDEX.md` to match the current structure, creating it only if missing
   
6. **Update Documentation:**
   - Fill documentation gaps
   - Update existing documentation
   
7. **Verify:**
   - Verify agents can work with current structure
   - Verify all paths are correct
   - Verify file-placement-guide is accurate

**Output:**
- Updated core files (`file-placement-guide.md`, `global-rules.md`, `hpo.md`)
- Updated all agent files
- Updated all mode files
- Updated all workflow files
- New folders and documentation
- Working shared process adapted to the current structure

## Output Locations

- **Refactoring Plan:** `refactoring/plan.md`
- **Implementation Plan (when needed):** `refactoring/implementation-plan.md`
- **Structure Analysis (when needed):** `refactoring/structure-analysis.md`
- **Canonical Agent Contracts:** `0-agents/agents/`
- **Updated Documentation:** Current project structure

## Forbidden Actions

- ❌ **Forcing structure changes** → Respect existing structure
- ❌ **Moving source code** → Keep code where it is
- ❌ **Renaming existing files** → Keep current naming unless explicitly approved
- ❌ **Breaking existing workflows** → Adapt, don't break
- ❌ **Creating duplicate structure** → Map to existing, don't duplicate

## Success Criteria

- ✅ Agents can work with current structure
- ✅ Documentation gaps filled
- ✅ INDEX.md created based on current structure
- ✅ Shared processes adapted to the current structure
- ✅ No major code restructuring required
- ✅ Team can continue working with familiar structure

## Related Documents

- **[Refactor Agent](../agents/refactor-agent.md)** - Agent responsible for refactoring analysis
- **[Boost Mode](boost.md)** - For new projects (different use case)
- **[Deliver Mode](deliver.md)** - For executing refactoring plan

---

*Use Refactor Mode to gradually adopt the shared workflow standards while preserving the existing project structure.*
