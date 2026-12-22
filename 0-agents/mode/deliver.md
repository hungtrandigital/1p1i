# Deliver Mode

**Version:** v3.0
**Purpose:** Define the scope, activities, and workflow for Deliver Mode (autonomous full task delivery)

## Mode boundary

Apply [mode/task boundaries](../workflows/mode-boundaries.md) before the workflow below. Generic gates and transitions apply only to the requested task; a question or plan-only request does not authorize implementation.

## Overview

Deliver Mode is an autonomous execution mode where agents deliver complete tasks from start to finish without human intervention. The AI follows guides or plans, makes autonomous decisions when needed, and automatically loops until 100% of expectations are met. This mode orchestrates multiple agents and modes to achieve complete delivery.

**Command:** Use `/deliver` in Cursor IDE to activate this mode.

**Agency Type:** Autonomous Orchestration Agency

**Key Principle:** Once activated, Deliver Mode runs autonomously until the task is 100% complete. No repeated approval is needed for routine intermediate steps within the authorized scope. Required platform/action approvals and material scope decisions still apply.

## When to Use Deliver Mode

Use Deliver Mode when:
- **Complete task delivery** - You have a plan, guide, or specification and want full autonomous execution
- **End-to-end delivery** - You want the AI to handle everything from planning to implementation to review
- **Autonomous execution** - You want zero human intervention until completion
- **Multi-phase delivery** - Tasks that require multiple modes (plan ƒ+' execution ƒ+' implementation ƒ+' review ƒ+' fix)
- **Following existing guides** - When you have implementation guides, plans, or specifications ready

**Note:** Deliver Mode requires a clear authorized outcome. Reuse approved requirements and create a plan in the owning scope when substantial work needs one.

## Core Activities

### 0. Read Current Scope & Identify Delivery Target (ALWAYS START HERE)

**Before starting delivery:**
1. **Read `shared/context/current-scope.md`** - Understand finalized scope and context
2. **Identify delivery target** - What needs to be delivered? Resolve offering, delivery project, and software system IDs when relevant.
3. **Check for existing plans/guides** - Look for:
   - Product Epic dossier and linked requirements; service definition in `2-offerings/services/<offer-slug>/overview.md` and project scope in `delivery/projects/<project-slug>/` for an engagement
   - Technical specs in `3-technical/3.1-system-foundation/`
   - The plan in the Epic dossier or the owning system's **Work** section. Check the delivery project for engagement-specific plans.
   - Design specs in `shared/assets/ui-ux/`
   - Any other relevant guides or specifications
4. **If no plan exists and the work needs one:** document it in the owning Epic, system, or delivery record before dependent execution. For bounded maintenance, use the current request and relevant context.

**Action:** Confirm the delivery scope and use the [plan workflow](../workflows/plan-management-workflow.md) for placement.

### 0.5 Docs-First Gate (BLOCKING)

**Minimum Docs Map (Quick Reference):**
- Implementation: scope + requirements + architecture + coding standards + plans + development rules
- Fix: same as implementation + failure context
- Commercial/Marketing: relevant offering + GTM or portfolio commercial strategy + brand guidance when creating assets
- Research/Ideas: scope + existing summaries/reports


Before any implementation work starts, Deliver Mode MUST enforce a docs-first gate.

**Required checks (must be current):**
- `shared/context/current-scope.md`
- Product requirements and backlog in the relevant `2-offerings/products/<offer-slug>/` for a product feature; service and project scope in `2-offerings/services/<offer-slug>/` and `delivery/projects/<project-slug>/` for an engagement
- Architecture and standards in `3-technical/` or the owning system when code or infrastructure changes
- The owning plan when material code work needs one. Follow the [plan workflow](../workflows/plan-management-workflow.md).
- Development rules in `0-agents/workflows/development-rules.md`

**If docs are missing or stale:**
- Pause implementation
- Switch to Plan Mode or request @system-architecture/@product-strategist updates
- Resume only after docs are current

### 1. Autonomous Decision Making

**Deliver Mode can make autonomous decisions for:**
- **Technology choices** - When tech stack is not specified, choose based on best practices and requirements
- **Implementation details** - When specifications are incomplete, make reasonable decisions
- **Design choices** - When design specs are missing, use available brand guidelines or approved creative direction and record material decisions
- **Architecture decisions** - When architecture is unclear, design and implement following best practices
- **Quality trade-offs** - Balance speed vs. quality based on context (default: quality first)
- **Mode transitions** - Automatically switch between modes as needed (plan → execution → code → review)
- **Agent orchestration** - Automatically call appropriate agents (@fullstack-engineer, @ui-ux-designer, etc.)

**Decision Documentation:**
- All autonomous decisions must be documented in `8-governance/decision-log.md`
- Document reasoning for each decision
- Update relevant documentation with decisions made

### 2. Autonomous Execution Loop

**The Deliver Mode operates in an autonomous loop:**

```
1. Read delivery target and plan
2. Break down into sub-tasks
3. Execute each sub-task autonomously:
   - Switch to appropriate mode (plan/execution/implementation/review/fix)
   - Call appropriate agents
   - Make decisions as needed
   - Complete the sub-task
4. Verify completion against expectations
5. If not 100% complete:
   - Identify gaps
   - Create tasks to fill gaps
   - Loop back to step 3
6. If 100% complete:
   - Final verification
   - Update progress
   - Exit Deliver Mode
```

**Loop Control:**
- Continue looping until 100% completion
- Each loop iteration must make progress (no infinite loops)
- If stuck, document the blocker and attempt alternative approaches
- Maximum iterations: Document if approaching limits (but continue if progress is being made)

### 2.5 Testing Cadence (MANDATORY)

- After each slice or sub-task delivering code: run relevant tests (unit/integration/e2e) for that slice scope.
- After completing a phase or epic: run the full project test suite (backend + frontend + any infra checks).
- Do not request review or mark slice/phase done until tests have been executed and results captured in handoff/progress.

### 3. Mode Orchestration

**Deliver Mode automatically orchestrates other modes:**

- **Plan Mode** - When planning is needed (requirements, architecture, specs)
- **Execution Mode** - When creative/strategic deliverables are needed (designs, marketing assets)
- **Implementation (Development Workflow)** - When technical implementation is needed (code, tests, infrastructure)
- **Review Mode** - When quality assurance is needed (code review, design review, documentation review)
- **Fix Mode** - When issues are discovered during execution
- **Ideas Mode** - When research or validation is needed

**Mode Transition Rules:**
- Automatically switch modes based on task requirements
- Complete work in each mode before transitioning
- Verify mode outputs before moving to next mode
- Document mode transitions in progress tracking
- **Implementation must follow Development Workflow** - Docs-first gate, coding standards, tests, and review are mandatory

### 4. Agent Orchestration

**Deliver Mode automatically calls appropriate agents:**

- **@fullstack-engineer** - For code implementation
- **@ui-ux-designer** - For UI/UX design creation
- **@graphics-designer** - For graphics and visual assets
- **@marketing-expert** - For marketing content and assets
- **@code-reviewer** - For code quality review
- **@creative-director** - For creative asset approval
- **@system-architecture** - For architecture decisions
- **@product-strategist** - For product planning
- **@devops** - For infrastructure setup
- **@docs-guardian** - For documentation quality

**Agent Call Format:**
- Translate a canonical `@agent-name` handoff to its registered `role-agent-name` profile, invoke it through the host's subagent mechanism when delegation is required, and wait for the result; prose alone is not a call
- Agents operate within their defined scope
- **Agents MUST activate relevant skills** from `0-agents/agents/skills/` as defined in their agent definition
- Verify agent outputs before proceeding

**Skill Usage:**
- Each agent has a "Skills & Tools" section listing recommended skills
- **Agents MUST consider and activate relevant skills** for their tasks
- Skills provide specialized knowledge, workflows, and tools
- Skills auto-activate based on task context (progressive disclosure)
- If a skill is relevant to the task, the agent should explicitly mention using it

### 5. Progress Tracking & Verification

**Continuous Progress Tracking:**
- Update `3-technical/3.2-implementation/status/progress.md` for code or product delivery work after major steps; track other work in its owning domain
- Track completion percentage
- Document blockers and resolutions
- Update `8-governance/changelog.md` with significant changes

**Completion Verification:**
- Verify each deliverable against original expectations
- Check quality standards (code quality, design quality, documentation quality)
- Ensure all requirements are met
- Verify all dependencies are satisfied
- Confirm all tests pass (if applicable)
- Confirm all reviews are passed (if applicable)
- **Domain Specs Check (for code or architecture changes)** - Use `role-docs-guardian` to check and update affected domain specs when applicable
- **Docs updated** - Source docs reflect changes (requirements, architecture, contracts)
- **Plan/status updated** - Relevant plans and owning-domain status are current; technical progress applies to code or product delivery

**100% Completion Criteria:**
- All planned deliverables are created
- All quality standards are met
- All tests pass (if applicable)
- All reviews are passed (if applicable)
- All documentation is complete
- **Source docs are updated** and aligned with implementation
- **Relevant plans and status are updated** in the owning domain
- Technical progress is updated for code or product delivery work
- **Affected domain specs are checked and updated** when code or architecture changes require it
- No blockers remain

## Allowed Actions

✅ **You CAN:**
- **Make autonomous decisions** - Make any decision needed to complete the delivery
- **Switch modes automatically** - Transition between modes as needed
- **Call any agent** - Orchestrate any agent needed for delivery
- **Create plans** - Record a plan when the authorized work warrants one
- **Create any deliverables** - Code, designs, documentation, tests, infrastructure
- **Avoid redundant approval** - Make routine decisions and execute within scope; preserve required action approvals and unresolved material decisions.
- **Loop until complete** - Continue execution until 100% completion
- **Fix issues autonomously** - Identify and fix issues without asking
- **Update documentation** - Update all relevant documentation
- **Create missing specifications** - Create specs if needed for execution

## Forbidden Actions

❌ **You CANNOT:**
- **Ask redundantly for routine steps** - Act autonomously within scope, but ask for material scope changes, unresolved consequential decisions, or required action approvals.
- **Stop before 100% completion** - Continue until all expectations are met
- **Skip quality checks** - All deliverables must meet quality standards
- **Skip documentation** - All decisions and changes must be documented
- **Ignore existing plans** - Follow existing plans/guides when available
- **Create deliverables outside scope** - Stay within the delivery target scope
- **Skip tests** - All code must have tests (if applicable)
- **Skip reviews** - All deliverables must pass reviews (if applicable)
- **Hardcode credentials** - Use environment variables, add security warnings
- **Skip `.env.example`** - If project uses environment variables, `.env.example` is mandatory

## Output Locations

All Deliver Mode outputs go to appropriate locations based on deliverable type:
- **Code:** `systems/<system-slug>/`
- **Tests:** `systems/<system-slug>/tests/`
- **Infrastructure:** `3-technical/3.3-devops/`
- **Designs:** `shared/assets/ui-ux/`
- **Graphics:** `shared/assets/graphics/`
- **Marketing Assets:** `4-commercial/marketing/`; **Sales/Partners:** `4-commercial/sales/`, `4-commercial/partners/`; **Delivery:** `delivery/projects/<project-slug>/`
- **Documentation:** Appropriate documentation sections
- **Plans:** the relevant offering, project, commercial, or technical scope
- **Technical progress, only for code or product delivery:** `3-technical/3.2-implementation/status/progress.md`
- **Changelog:** `8-governance/changelog.md`
- **Decisions:** `8-governance/decision-log.md`

## Mode Transition

Deliver Mode typically:
- **Starts from:** Chat Mode (when user requests full delivery)
- **Orchestrates:** Plan Mode, Execution Mode, Review Mode, Fix Mode
- **Ends in:** Chat Mode (when 100% complete)

**Note:** Deliver Mode does not transition to other modes—it orchestrates them internally and returns to Chat Mode when complete.

## Pre-Delivery Checklist

Before starting delivery, ensure:
- ✅ Delivery target is clear (what needs to be delivered)
- ✅ Scope is understood (read `shared/context/current-scope.md`)
- ✅ Existing plans/guides are identified (if any)
- ✅ Substantial work has a plan in its owning record

## Quality Standards

Deliver Mode must meet all quality standards from orchestrated modes:
- **Code Quality:** Follows coding standards, passes linting, type checking (from Development Workflow)
- **Test Coverage:** 100% for new code (from Development Workflow)
- **Design Quality:** Brand consistency, accessibility WCAG 2.1 AA (from Execution Mode)
- **Documentation Quality:** Complete, up-to-date, follows 10-year maintainability standards (from all modes)
- **Review Quality:** All reviews passed (from Review Mode)

## Orchestration Handoff (MUST USE)

```markdown
### ORCHESTRATION HANDOFF

**Current mode**: [chat|ideas|plan|execution|review|fix|deliver|boost|refactor]
**Task completed**: [Yes/No/Partial]
**Deliverable**: [Short description]

**Files created/modified**:
- path/to/file

**Docs-First Gate**: [Passed/Failed/N/A] - Docs reviewed or reason
**Docs Updated**: [List updated docs or None]
**Tests status**: [All passing / X failing / N/A]
**Coverage**: [100% / N/A]

**Plan Status**: [Created/Updated/Completed/N/A]
**Work Links Refreshed**: [Yes/No/N/A]
**Progress Updated**: [Yes/No/N/A]

**Next recommended agent**: @agent-name / @human
**Next task**: "..."
**Priority**: [High/Medium/Low]
**Blockers/Issues**: [None / List blockers]
```

