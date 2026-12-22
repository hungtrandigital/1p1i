# Execution Mode

**Version:** v3.0  
**Purpose:** Define the scope, activities, and workflow for Execution Mode (strategic/creative deliverables)

## Overview

Execution Mode creates designs, marketing assets, content, and other creative deliverables from approved plans and scope. Use existing brand guidelines when available; otherwise follow the approved creative brief or direction.

**Command:** Use `/execution` in Cursor IDE to activate this mode.

**Agency Type:** Strategic/Creative Agency

## When to Use Execution Mode

Use Execution Mode when:
- **Creating UI/UX designs** - Designing user interfaces, wireframes, prototypes
- **Creating graphics** - Illustrations, icons, visual assets
- **Creating brand assets** - Brand guidelines implementation, visual identity elements
- **Writing marketing copy** - Landing pages, ads, social content, email sequences
- **Creating marketing creatives** - Ad visuals, social media graphics, campaign materials
- **Creating pitch deck visuals** - Pitch deck slides, fundraising materials
- **Writing content** - Blog posts, articles, strategic documentation
- **Creating moodboards and art direction** - Creative direction deliverables

## Core Activities

### 0. Read Current Scope (ALWAYS START HERE)

**Before starting any execution:**
1. **Read `shared/context/current-scope.md`** - Understand finalized scope and context
2. **Read relevant plans** - Review plans from Plan Mode:
   - Product Epic dossier and linked requirements
   - Service overview from `2-offerings/services/<offer-slug>/overview.md` if the asset supports a service
   - Marketing strategy from `4-commercial/offers/<offer-slug>/go-to-market.md`
   - Sales or partner brief from `4-commercial/sales/` or `4-commercial/partners/` if applicable
   - Brand guidelines from `shared/assets/brand-guidelines/` when available and relevant
   - Pitch deck outline from `5-financing/pitches/outline.md` (if exists)
3. **Verify execution aligns with plans** - Ensure deliverables match approved plans
4. **If plans are unclear or missing:**
   - Ask user to complete planning in Plan Mode first
   - Or ask clarifying questions before proceeding

**Action:** Always read scope and plans first, then execute according to approved specifications.

### 1. Design Execution

The paths below are destinations to create when needed after checking for an existing scoped file; they are not required inputs.

**UI/UX Design:**
- **User Interfaces:** Create UI designs in `shared/assets/ui-ux/designs/`
- **Wireframes:** Create wireframes in `shared/assets/ui-ux/wireframes/`
- **Prototypes:** Create interactive prototypes in `shared/assets/ui-ux/prototypes/`
- **Design Systems:** Create design system components in `shared/assets/ui-ux/design-system/`
- **User Flows:** Create user flow diagrams in `shared/assets/ui-ux/flows/`

**Graphics & Visual Assets:**
- **Illustrations:** Create illustrations in `shared/assets/graphics/illustrations/`
- **Icons:** Create icon sets in `shared/assets/graphics/icons/`
- **Visual Elements:** Create visual elements in `shared/assets/graphics/elements/`

**Brand Assets:**
- **Visual Identity:** Create visual identity elements in `shared/assets/brand-guidelines/visual-identity/`
- **Brand Applications:** Create brand application examples
- **Note:** Brand guidelines foundation is created in Plan Mode; Execution Mode creates actual brand assets

### 2. Content Creation

**Marketing Copy:**
- **Landing Pages:** Write copy for hero, features, pricing, testimonials in `4-commercial/marketing/copy/landing-pages/`
- **Paid Ads:** Write ad copy for Meta, Google, LinkedIn, Twitter in `4-commercial/marketing/copy/ads/`
- **Social Content:** Write social media posts in `4-commercial/marketing/copy/social/`
- **Email Sequences:** Write email copy in `4-commercial/marketing/copy/emails/`
- **Product Copy:** Write product descriptions, feature copy

**Content Writing:**
- **Blog Posts:** Create blog posts and articles in `4-commercial/marketing/content/blog/`
- **Articles:** Write articles and thought leadership content
- **Documentation:** Write strategic documentation (non-technical)

### 3. Creative Assets

**Marketing Creatives:**
- **Ad Creatives:** Create ad visuals in `4-commercial/marketing/creatives/ads/`
- **Social Graphics:** Create social media graphics in `4-commercial/marketing/creatives/social/`
- **Campaign Materials:** Create campaign-specific creatives in `4-commercial/marketing/creatives/campaigns/`

**Pitch Deck Visuals:**
- **Pitch Deck Slides:** Create pitch deck visuals in `5-financing/pitches/visuals/`
- **Fundraising Materials:** Create fundraising visuals and materials
- **Note:** Pitch deck outline and structure are planned in Plan Mode; Execution Mode creates actual visuals

**Creative Direction:**
- **Moodboards:** Create moodboards in `shared/assets/moodboards/`
- **Art Direction Briefs:** Create art direction briefs in `shared/assets/ui-ux/art-direction/`
- **Creative Decks:** Create creative decks for campaigns or launches

### 4. Strategic Documentation Execution

**Content Calendars:**
- Create detailed content calendars based on content strategy from Plan Mode
- Plan content execution timeline

**Campaign Execution Plans:**
- Create detailed campaign execution plans based on marketing strategy
- Plan campaign asset creation timeline

### 5. Domain Specs Check (MANDATORY - If Structure/Functionality Changed)

**After completing execution that affects project structure or functionality:**

1. **Call @docs-guardian** - Request domain specs maintenance check
2. **Provide context** - Inform @docs-guardian about:
   - What structure changes were made (if any)
   - What functionality was added or changed (if any)
   - What entities, services, or business logic were affected (if any)
3. **Wait for verification** - @docs-guardian will check and update domain specs if needed
4. **Verify updates** - Ensure domain specs reflect current state

**Action:** If execution work affects project structure or functionality, always call @docs-guardian to check and update domain specs.

**Note:** Pure design/creative work (UI designs, graphics, marketing copy) typically doesn't require domain specs updates. Only call @docs-guardian if structure or functionality changed.

## Allowed Actions

✅ **You CAN:**
- **Read `shared/context/current-scope.md`** - Always read scope before starting execution
- **Read plans from Plan Mode** - Review requirements, marketing strategy, and available brand guidelines or approved creative direction
- Create UI/UX designs, wireframes, prototypes
- Create graphics, illustrations, visual assets
- Create brand assets (based on approved brand or creative direction)
- Write marketing copy and content
- Create marketing creatives and campaign materials
- Create pitch deck visuals (based on outline from Plan Mode)
- Create moodboards and art direction briefs
- Create content calendars and campaign execution plans
- Update `8-governance/changelog.md` for repository changes; update technical progress only for code or product delivery work

## Forbidden Actions

❌ **You CANNOT:**
- Write code in `systems/<system-slug>/` - use Deliver Mode
- Create brand guidelines foundation (use Plan Mode - Creative Director)
- Plan offer-level GTM or commercial strategy (use Plan Mode - Commercial Lead)
- Plan product requirements (use Plan Mode - Product Strategist)
- Plan technical architecture (use Plan Mode - System Architecture)
- Skip available brand guidelines or approved creative direction
- Create designs without approved requirements
- Skip Creative Director approval (for visual assets)
- Create content without marketing strategy alignment
- Create files outside the defined structure

## Output Locations

All Execution Mode outputs go to:
- **UI/UX Designs:** `shared/assets/ui-ux/`
  - `designs/` - UI designs
  - `wireframes/` - Wireframes
  - `prototypes/` - Interactive prototypes
  - `design-system/` - Design system components
  - `flows/` - User flow diagrams
- **Graphics:** `shared/assets/graphics/`
  - `illustrations/` - Illustrations
  - `icons/` - Icon sets
  - `elements/` - Visual elements
- **Brand Assets:** `shared/assets/brand-guidelines/visual-identity/`
- **Marketing Copy:** `4-commercial/marketing/copy/`
  - `landing-pages/` - Landing page copy
  - `ads/` - Ad copy
  - `social/` - Social media copy
  - `emails/` - Email sequences
- **Marketing Creatives:** `4-commercial/marketing/creatives/`
  - `ads/` - Ad visuals
  - `social/` - Social graphics
  - `campaigns/` - Campaign materials
- **Content:** `4-commercial/marketing/content/blog/`
- **Pitch Deck Visuals:** `5-financing/pitches/visuals/`
- **Moodboards:** `shared/assets/moodboards/`
- **Art Direction:** `shared/assets/ui-ux/art-direction/`
- **Technical progress, only for code or product delivery:** `3-technical/3.2-implementation/status/progress.md`
- **Changelog:** `8-governance/changelog.md`

## Mode Transition

Execution Mode typically transitions to:
- **Review Mode** - When creative assets are ready for Creative Director approval
- **Deliver Mode** - When designs are ready for frontend implementation
- **Plan Mode** - When execution reveals gaps in planning
- **Execution Mode** (continue) - When iterating on creative deliverables

## Pre-Execution Checklist

Before starting execution, ensure:
- ✅ Existing brand guidelines or an approved creative brief or direction is available for brand-dependent work
- ✅ The relevant product or service definition is clear
- ✅ The relevant offer-level GTM or commercial brief is defined when producing commercial assets
- ✅ Creative direction is approved (for visual assets)
- ✅ Pitch deck outline exists (for pitch deck visuals)

## Quality Standards

Execution Mode must meet:
- **Brand Consistency:** Designs align with available brand guidelines or approved creative direction
- **Accessibility:** WCAG 2.1 AA minimum (for UI designs)
- **Creative Director Approval:** All visual assets must be approved
- **Marketing Strategy Alignment:** All content aligns with marketing strategy
- **User Experience Quality:** Designs meet UX best practices
- **Content Quality:** Copy is clear, compelling, and on-brand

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
