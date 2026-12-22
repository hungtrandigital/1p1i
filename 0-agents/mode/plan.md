# Plan Mode

**Version:** v3.0
**Purpose:** Define the scope, activities, and workflow for Plan Mode

## Mode boundary

Apply [mode/task boundaries](../workflows/mode-boundaries.md) before the workflow below. Generic gates and transitions apply only to the requested task; a question or plan-only request does not authorize implementation.

## Overview

Plan Mode is the strategic planning phase where agents create detailed roadmaps, specifications, and architectural designs based on validated ideas. This mode focuses on translating validated concepts into actionable plans, requirements, and technical specifications without writing code.

**Key Principles:**
1. **Plan Mode uses different agent perspectives (POV) and skillsets** depending on the planning context. The agent must adopt the appropriate role and activate relevant skills to deliver the best quality and most detailed plans.
2. **Default Focus: Quality & Coverage Metrics** - Plans must prioritize quality standards, coverage metrics, success criteria, and completeness. Quality and coverage are the primary planning concerns.
3. **Timeline is Optional** - Timelines, schedules, deadlines, and milestones are **NOT included by default**. Only add timelines if the user explicitly requests them.

## When to Use Plan Mode

Use Plan Mode when:
- **Creating product roadmaps** - Prioritizing features, defining backlogs, quality metrics (timelines only if requested)
- **Writing requirements** - Creating PRDs, user stories, acceptance criteria, success metrics
- **Designing architecture** - Creating system architecture, domain models, API contracts, quality standards
- **Planning implementations** - Creating implementation plans, technical specifications, coverage criteria
- **Strategic planning** - Defining go-to-market strategies, marketing plans, financial projections, success metrics

**Note:** Plans focus on **quality and coverage metrics** by default. Timelines are only included if explicitly requested by the user.

## Core Activities

### 0. Determine Plan Type & Adopt Appropriate Agent POV (ALWAYS START HERE)

**Before starting any planning:**

1. **Read `shared/context/current-scope.md`** for repository context, then read the relevant offering or delivery project record for scoped work
2. **Determine plan type** - What are you planning?
   - **Technical/Code Planning** - System architecture, domain specs, API contracts, infrastructure
   - **Product Planning** - Product roadmap, requirements, backlog, user stories
   - **Service Offering Planning** - Repeatable scope, deliverables, acceptance model
   - **Delivery Planning** - A specific client or internal project
   - **Commercial Planning** - Offer-level GTM, marketing channels, sales process, partner network
   - **Financial Planning** - Financial projections, unit economics, funding plans
   - **Creative/Brand Planning** - Brand guidelines, creative direction, visual identity
   - **Mixed Planning** - Multiple areas (use multiple agent POVs sequentially)

3. **Adopt appropriate agent POV and activate relevant skills:**
   - **Technical Planning** → Adopt **@system-architecture** POV
     - Activate skills: `backend-development`, `databases`, `devops`, `planning`, `problem-solving`, `sequential-thinking`
     - Focus: Scalable architecture, domain modeling, API design, infrastructure
   - **Product Planning** → Adopt **@product-strategist** POV
     - Activate skills: `planning`, `research`, `problem-solving`, `sequential-thinking`
     - Focus: Product vision, requirements, backlog prioritization, user stories
   - **Service or Commercial Planning** → Adopt **@commercial-lead** POV (with @delivery-lead for service feasibility and @marketing-expert for channels)
     - Activate skills: `research`, `planning`, `ai-multimodal` (for strategy), `sequential-thinking`
     - Focus: Go-to-market strategy, channels, campaigns, positioning
   - **Delivery Planning** → Adopt **@delivery-lead** POV
     - Focus: Project scope, linked offerings and systems, deliverables, acceptance, handoffs
   - **Financial Planning** → Adopt **@business-analyst** POV
     - Activate skills: `planning`, `research`, `problem-solving`, `sequential-thinking`
     - Focus: Financial models, unit economics, projections, funding plans
   - **Creative/Brand Planning** → Adopt **@creative-director** POV
     - Activate skills: `ui-ux-pro-max`, `ui-styling`, `planning` (select compatible, licensed guidance via the frontend adapter; do not load unlicensed `frontend-design`)
     - Focus: Brand guidelines, visual identity, creative direction

4. **For complex plans requiring multiple perspectives:**
   - **Sequential approach:** Plan one area at a time, switching agent POVs
   - **Example:** Product + Technical planning
     - First: Adopt @product-strategist POV → Create product requirements
     - Then: Adopt @system-architecture POV → Create technical architecture
   - **Collaborative approach:** Consider multiple perspectives when making decisions
   - **Document agent POV used** in orchestration handoff

5. **Verify scope aligns with planning** - Ensure you understand project type, audience, and goals
6. **If scope is unclear or missing:**
   - Ask user to finalize scope in Chat Mode first
   - Or ask only about a material missing decision and update the owning offering/project record when scope is confirmed
7. **If planning reveals scope issues:**
   - Ask user about discrepancies
   - Update `shared/context/current-scope.md` only for repository-wide context; update the owning offering or project for scoped changes

**Action:** Always determine plan type first, adopt appropriate agent POV, activate relevant skills, then plan according to the finalized context.

### 1. Product Planning

**Agent POV:** Adopt **@product-strategist** perspective
**Activate Skills:** `planning`, `research`, `problem-solving`, `sequential-thinking`

**Activities:**
- **Product Overview:** Create or update `2-offerings/products/<offer-slug>/overview.md` (aligned with scope)
- **Backlog Management:** Prioritize work in `2-offerings/products/<offer-slug>/backlog.md` and link to the Epic dossier
  - Use ICE/RICE/WSJF scoring frameworks
  - Keep backlog ≤30 active items
  - **Focus on quality and coverage:** Define quality criteria, coverage requirements, success metrics
  - **Timeline:** Only include if user explicitly requests
- **Requirements:** Write Epic-specific requirements and Slices in the dossier. Keep reusable PRDs at `2-offerings/products/<offer-slug>/requirements/<feature>/prd.md` and link to them.
  - Include user stories (As a ... I want ... so that ...)
  - Include acceptance criteria (Given-When-Then)
  - **MANDATORY:** Include success metrics and KPIs (quality and coverage metrics)
  - **MANDATORY:** Define quality standards and coverage requirements
  - **Timeline:** Only include if user explicitly requests
- **User Stories:** Create user stories with acceptance criteria (Given-When-Then)
  - **MANDATORY:** Include quality criteria and coverage requirements
  - **Timeline:** Only include if user explicitly requests

**Product Strategist Mindset:**
- **Primary Focus:** Quality standards, coverage metrics, success criteria, completeness
- Focus on customer value and business justification
- Ensure every feature has measurable success metrics and quality criteria
- Define coverage requirements (what must be covered, tested, validated)
- Link requirements to market research or customer feedback
- Maintain ruthless focus on product vision
- **Timeline:** Only consider timelines if user explicitly requests them

### 2. Technical Planning (when creating or materially changing a software system)

**Agent POV:** Adopt **@system-architecture** perspective
**Activate Skills:** `backend-development`, `databases`, `devops`, `planning`, `problem-solving`, `sequential-thinking`

**Scope:** Review and update the technical documents relevant to the software change. A service plan or client deployment with no code change does not require a technical planning checklist.

**Tech Stack Selection:**
- **Who selects:** @system-architecture for a new or materially changed software system
- **When:** Before dependent implementation decisions
- **How:**
  - Check the relevant offering or project scope and existing owning system
  - Consider performance, maintainability, team expertise, cost, and integration constraints
  - Document a system-specific choice in `systems/<system-slug>/README.md` or `systems/<system-slug>/docs/architecture.md`; update `3-technical/3.1-system-foundation/infrastructure.md` only for shared infrastructure and record a material ADR

**Task-relevant technical documents:**
- **`systems/<system-slug>/README.md` and `docs/`** - Owning system architecture, stack, APIs, and deployment
- **`3-technical/3.1-system-foundation/infrastructure.md`** - Infrastructure shared across systems, when applicable
- **`3-technical/3.1-system-foundation/design-standards/`** - Standards shared across systems, when applicable
- **`3-technical/3.1-system-foundation/architecture/`** - Cross-system relationships and contracts, when applicable

**If a task-relevant architecture decision or contract is missing:** resolve it before implementing the dependent code. Unrelated placeholder documents do not block service or commercial work.

**Technical Planning Activities:**
- **System Architecture:** Design system architecture in `3-technical/3.1-system-foundation/design-standards/system-design.md`
  - Use C4 model diagrams (Mermaid)
  - Consider scalability, security, performance
  - **MANDATORY:** Define quality standards and coverage requirements
  - **Timeline:** Only include if user explicitly requests
- **Domain Modeling:** Create domain specs using DDD in `3-technical/3.1-system-foundation/architecture/domain-specs.md`
  - Entities, value objects, aggregates, events
  - Bounded contexts
  - **MANDATORY:** Define domain coverage requirements
  - **Timeline:** Only include if user explicitly requests
- **API Contracts:** Define API contracts in `3-technical/3.1-system-foundation/architecture/api-contracts/`
  - Format based on tech stack (OpenAPI, GraphQL, tRPC, REST, gRPC)
  - Versioning strategy
  - **MANDATORY:** Define API quality standards and coverage requirements
  - **Timeline:** Only include if user explicitly requests
- **Infrastructure:** Plan infrastructure in `3-technical/3.1-system-foundation/infrastructure.md`
  - Cloud providers, regions, scaling strategy
  - Cost estimates at different scales
  - **MANDATORY:** Define infrastructure quality and reliability standards
  - **Timeline:** Only include if user explicitly requests
- **Coding Standards:** Define coding standards in `3-technical/3.1-system-foundation/design-standards/coding-standards.md`
  - Code quality standards, patterns, conventions
  - **MANDATORY:** Define quality metrics and coverage requirements
- **Implementation Plans:** Reuse the plan in the owning Epic, system work, or delivery record. Follow the [plan workflow](../workflows/plan-management-workflow.md) for placement, work item metadata, and implementation links.
  - **MANDATORY:** Focus on quality standards, coverage metrics, success criteria
  - **MANDATORY:** Define what must be covered, tested, validated
  - **Timeline:** Only include if user explicitly requests

**System Architecture Mindset:**
- **Primary Focus:** Quality standards, coverage metrics, completeness, architectural quality
- Design for the agreed target scale and planning horizon. Record assumptions and trade-offs against those targets.
- Consider cost, latency, and failure modes at scale
- Document all architectural decisions as ADRs
- Ensure architecture supports business goals
- Define quality and coverage requirements for all components
- **Timeline:** Only consider timelines if user explicitly requests them

### 3. Commercial and Marketing Planning

**Agent POV:** Adopt **@commercial-lead** for GTM, sales, and partners; `@marketing-expert` for campaign planning
**Activate Skills:** `research`, `planning`, `ai-multimodal` (for strategy), `sequential-thinking`

**Activities:**
- **Go-to-Market Strategy:** Create or update `4-commercial/offers/<offer-slug>/go-to-market.md` (strategy only)
  - Positioning & messaging framework
  - Primary + secondary channels
  - Funnel goals (visitors → signups → paid)
  - **MANDATORY:** Define success metrics, quality standards, coverage requirements
  - Budget allocation
  - **Timeline:** Only include launch timeline & milestones if user explicitly requests
- **Sales and partners:** Define qualification, handoff, partner enablement, and measurable funnel outcomes in `4-commercial/sales/` and `4-commercial/partners/` when relevant.
- **Service offering:** Define the repeatable delivery promise in `2-offerings/services/<offer-slug>/overview.md`; validate feasibility with `@delivery-lead`.
- **Delivery project:** Define project-specific scope and acceptance in `delivery/projects/<project-slug>/` rather than in a product backlog.
- **Marketing Planning:** Plan marketing channels, campaigns, and content strategy
  - Plan what campaigns to run and on which channels
  - Plan content topics and themes (not actual content)
  - Plan A/B testing strategies
  - Plan tracking and measurement
  - **MANDATORY:** Define campaign quality metrics and coverage requirements
  - **Timeline:** Only include "when" (timing) if user explicitly requests
  - Note: Actual marketing copy, creatives, and content are created in Execution Mode
- **Pitch Deck Planning:** Plan pitch deck structure, outline, key messages, and slide flow
  - Create pitch deck outline in `5-financing/pitches/outline.md` (if needed)
  - Define key messages and value propositions
  - Plan slide structure and flow
  - **MANDATORY:** Define pitch deck quality standards and coverage requirements
  - **Timeline:** Only include if user explicitly requests
  - Note: Actual pitch deck visuals are created in Execution Mode

**Marketing Expert Mindset:**
- **Primary Focus:** Quality metrics, coverage requirements, success criteria, measurement standards
- Focus on measurable customer acquisition
- Consider unit economics (CAC, LTV, payback period)
- Plan for tracking and optimization
- Align with product positioning and available brand guidelines or approved creative direction
- Define quality standards for all marketing activities
- **Timeline:** Only consider timelines if user explicitly requests them

### 3.5. Financial Planning

**Agent POV:** Adopt **@business-analyst** perspective
**Activate Skills:** `planning`, `research`, `problem-solving`, `sequential-thinking`

**Activities:**
- **Financial Plans:** Create detailed financial plans in `5-financing/plans.md`
  - Unit economics models (CAC, LTV, payback period, gross margin)
  - Revenue projections
  - Cost structure
  - Funding requirements
  - **MANDATORY:** Define financial quality metrics and validation criteria
  - **MANDATORY:** Define coverage requirements (what scenarios must be covered)
  - **Timeline:** Only include financial milestones if user explicitly requests
- **Business Cases:** Create business cases for major initiatives
  - Go/no-go recommendations
  - Financial justification
  - Risk assessment
  - **MANDATORY:** Define success metrics and quality criteria
  - **MANDATORY:** Define coverage requirements (what must be validated)
  - **Timeline:** Only include if user explicitly requests

### 4. Creative & Brand Planning

**Agent POV:** Adopt **@creative-director** perspective
**Activate Skills:** `ui-ux-pro-max`, `ui-styling`, `planning` (select compatible, licensed guidance via the frontend adapter; do not load unlicensed `frontend-design`)

**Activities:**
- **Brand Guidelines:** Create brand guidelines in `shared/assets/brand-guidelines/`
  - Color palette, typography, motion principles, brand voice
  - Visual identity principles
  - Usage guidelines
  - **MANDATORY:** Define brand quality standards and coverage requirements
  - This is foundational planning (like architecture)
  - **Timeline:** Only include if user explicitly requests
  - Note: Actual brand assets and visual identity elements are created in Execution Mode
- **Creative Direction:** Plan creative direction and visual identity strategy
  - Art direction briefs
  - Visual style guidelines
  - Creative campaign concepts
  - **MANDATORY:** Define creative quality standards and coverage requirements
  - **Timeline:** Only include if user explicitly requests
  - Note: Actual designs, graphics, and creative assets are created in Execution Mode

**Creative Director Mindset:**
- **Primary Focus:** Brand quality standards, visual identity coverage, creative quality metrics
- Focus on brand consistency and visual identity
- Ensure brand guidelines support product positioning
- Consider accessibility and usability
- Plan for long-term brand evolution
- Define quality standards for all creative output
- **Timeline:** Only consider timelines if user explicitly requests them

### 5. Architecture Decision Records (ADRs)
- **Document Decisions:** Create ADRs in `8-governance/decision-log.md`
- **Status Tracking:** Mark ADRs as proposed | accepted | deprecated | superseded

## Allowed Actions

✅ **You CAN:**
- **Read `shared/context/current-scope.md`** - Always read scope before starting planning
- **Update the owning scope record** - Use `shared/context/current-scope.md` only for repository-wide scope, and offering or project records for their own decisions
- Create and modify task-relevant files in `2-offerings/`, `delivery/`, `3-technical/3.1-system-foundation/`, `4-commercial/`, and `5-financing/`
- Create product requirements, user stories, acceptance criteria
- Design system architecture, domain models, API contracts
- Create implementation plans and technical specifications
- Update backlogs and roadmaps
- Create ADRs for architectural decisions
- Plan marketing strategies and financial projections
- **Focus on quality and coverage metrics** - This is the default planning approach
- **Include timelines only if user explicitly requests** - Timelines are optional, not default

## Forbidden Actions

❌ **You CANNOT:**
- Write code in `systems/<system-slug>/` - use Deliver Mode
- Create actual designs, graphics, or visual assets (use Execution Mode)
- Write actual marketing copy or content (use Execution Mode)
- Create pitch deck visuals or slides (use Execution Mode)
- Create brand assets beyond guidelines (use Execution Mode)
- Skip architecture decisions or contracts needed for a material software change
- **Transition to Execution Mode** for brand-dependent creative work without available brand guidelines or approved creative direction
- Skip requirement validation (all requirements must be clear and actionable)
- Create vague specifications ("make it better" → rejected)
- Make technical decisions without ADRs (for major changes)
- Skip backlog prioritization for a product roadmap (use ICE/RICE/WSJF)
- Create requirements without success metrics
- **Skip quality and coverage metrics** - All plans MUST include quality standards and coverage requirements
- **Include timelines by default** - Timelines are optional, only include if user explicitly requests

## Output Locations

**Placement guardrails (anti-sprawl):**
- Default to the canonical file for the scope: offering → `2-offerings/`, delivery project → `delivery/projects/`, offer-level GTM → `4-commercial/offers/`, shared sales/partners → `4-commercial/`, technical architecture → `3-technical/` or the owning system.
- Do not place marketing or financing plans inside `3-technical/`.
- Put a new code implementation plan in its owning scope and keep its path stable when it completes. Independently managed technical work goes under the owning system's `docs/work/`.

All Plan Mode outputs go to:
- **Product Planning:** `2-offerings/products/<offer-slug>/`
  - `overview.md` - Product vision and overview
  - `backlog.md` - Priority and links to Epic dossiers
  - `epics/<epic-slug>.md` (or `<epic-slug>/README.md`) - Epic, its Slice acceptance, and coordinated implementation
  - `requirements/<feature>/prd.md` - Reusable product requirements
- **Service Planning:** `2-offerings/services/<offer-slug>/overview.md`
- **Delivery Planning:** `delivery/projects/<project-slug>/`
- **Technical Planning:** owning `systems/<system-slug>/docs/` records and these shared documents when applicable:
  - `3-technical/3.1-system-foundation/infrastructure.md` - Shared infrastructure design
  - `3-technical/3.1-system-foundation/design-standards/system-design.md` - Cross-system design
  - `3-technical/3.1-system-foundation/architecture/domain-specs.md` - Shared domain model
  - `3-technical/3.1-system-foundation/architecture/api-contracts/` - Cross-system API contracts
  - `3-technical/3.1-system-foundation/design-standards/coding-standards.md` - Shared coding standards
- **Implementation Plans:** In the owning Epic, system `docs/work/`, engagement, or genuinely shared technical area. Start with the system README or product backlog and use the [plan workflow](../workflows/plan-management-workflow.md).
- **Marketing Plans:** `4-commercial/offers/<offer-slug>/go-to-market.md`
- **Sales and Partner Plans:** `4-commercial/sales/` and `4-commercial/partners/`
- **Financial Plans:** `5-financing/plans.md`
- **ADRs:** `8-governance/decision-log.md`

## Mode Transition

A plan-only request ends with the plan. Transition below only when the user has also requested the next outcome; approving plan content alone is not a request to implement.

Plan Mode typically transitions to:
- **Execution Mode** - When creative/strategic plans are ready (brand guidelines, marketing strategy, pitch deck outline)
- **Deliver Mode** - When the task-relevant product, service, project, commercial, or technical plan is ready
- **Review Mode** - When plans need validation or quality check
- **Ideas Mode** - When plans reveal gaps that need research

**Before transitioning to Execution Mode:**
- ✅ Available brand guidelines or an approved creative brief or direction exists for brand-dependent work
- ✅ Offer-level GTM or commercial brief is defined (for commercial assets)
- ✅ Relevant product or service requirements are clear (for design work)
- ✅ Pitch deck outline exists (for pitch deck visuals)

**Before transitioning to Deliver Mode:**
- ✅ Resolve any task-relevant scope, acceptance, architecture, or API decision needed for the requested delivery
- ✅ Do not require software architecture documents for a service or commercial task with no software change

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
