# Financing Workflow

## Purpose

This workflow coordinates market research → business analysis → financial projection to ensure all financial models are realistic, validated, and defensible.

## Agent Roles

| Agent | Responsibility | Output Location |
|-------|---------------|-----------------|
| @market-research | Gather market data, benchmarks, pricing, cost data | `1-ideas/market-research/` |
| @business-analyst | Build business cases, initial financial models, unit economics | `1-ideas/finance/`, business cases in `1-ideas/` |
| @finance-director | Detailed projections, scenario modeling, benchmark validation | `5-financing/projections/`, `5-financing/plans.md` |
| @product-strategist | Validate financial assumptions align with product strategy | `2-offerings/` |
| @commercial-lead | Validate pricing, sales and partner assumptions for products or services | `4-commercial/` |
| @delivery-lead | Validate project effort, delivery cost, and acceptance assumptions | `delivery/projects/` |
| @docs-guardian | Maintain financial documentation structure | All domains |

---

## Workflow Steps

### Phase 1: Market Research (Data Gathering)

**Agent:** @market-research  
**Mode:** ideas

**Inputs:**
- Product, service, project, or commercial initiative
- Target market hypothesis
- Competitor list (if known)

**Tasks:**
1. Define research objectives (including financial data requirements)
2. Conduct market research:
   - Market size (TAM/SAM/SOM) with methodology and sources
   - Competitor pricing analysis (public data from websites)
   - Customer acquisition data (CAC/CPA benchmarks by channel) when acquisition is in scope
   - Retention/churn benchmarks by segment for recurring offers
   - Unit economics data: LTV:CAC for recurring offers; utilization, delivery margin, and payment terms for services or projects
   - Growth or demand benchmarks from comparable offerings or projects
   - Relevant cost benchmarks (infrastructure, payroll, tools, delivery capacity, and subcontractors)
3. Document findings in `1-ideas/market-research/reports/[topic]-[YYYY-MM].md`
4. Update `1-ideas/market-research/summaries.md` with key findings

**Outputs:**
- Market research reports with sourced data
- Pricing benchmarks
- Cost benchmarks
- Growth rate data
- Summary in `summaries.md`

**Quality Checklist:**
- [ ] Market or opportunity size estimated with methodology and sources when relevant
- [ ] Pricing benchmarks from comparable offers or projects, with source count and gaps stated
- [ ] CAC benchmarks by channel when acquisition is in scope
- [ ] Retention/churn and LTV benchmarks for recurring offers, or utilization and delivery margin benchmarks for services/projects
- [ ] Growth or demand benchmarks from comparable offerings or projects
- [ ] Relevant cost benchmarks for infrastructure, payroll, tools, delivery, and subcontractors
- [ ] All data points dated and sourced
- [ ] Ranges provided where single-point estimates not available

**Handoff:**
```markdown
### ORCHESTRATION HANDOFF
**Current mode**: ideas  
**Task completed**: Yes  
**Next recommended agent**: @business-analyst  
**Next task**: "Build business case and initial financial model using market research data"  
**Priority**: High
```

---

### Phase 2: Business Analysis (Initial Modeling)

**Agent:** @business-analyst  
**Mode:** ideas

**Inputs:**
- Market research reports from Phase 1
- Relevant product or service offering, commercial initiative, delivery project, or portfolio scope; product requirements from @product-strategist only for product features
- `shared/context/current-scope.md`

**Tasks:**
1. Validate market research data quality
   - Check all required data points present
   - Flag data gaps and request additional research if needed
2. Build business case in `1-ideas/business-case-[scope].md`:
   - Problem & opportunity size
   - Expected revenue/cost savings (Year 1-3)
   - Success metrics & leading indicators
   - Quality standards and coverage requirements
   - Go/No-Go recommendation with confidence score
3. Build initial financial model in `1-ideas/finance/initial-financing-plan.md`:
   - Unit economics appropriate to scope (for example CAC/LTV for recurring offers, or utilization and delivery margin for service projects)
   - Revenue model (Base + Conservative scenarios)
   - Expense model (relevant headcount, infrastructure, delivery, marketing, and sales costs)
   - Runway calculation for portfolio financing, or project cash flow and payment schedule for a delivery project
4. Validate assumptions against benchmarks:
   - LTV:CAC, CAC payback, and churn benchmarks when the offering uses those measures; otherwise validate project margin, utilization, and payment timing
   - Growth or project demand realistic vs. comparables

**Outputs:**
- Business case document
- Initial financial model with Base + Conservative scenarios
- Assumption validation notes
- Data gap identification (if any)

**Quality Checklist:**
- [ ] All assumptions sourced (market research, benchmarks, or flagged as estimate)
- [ ] Unit economics validated against industry benchmarks
- [ ] Applicable unit economics, including LTV:CAC or project margin, validated or flagged with explanation
- [ ] CAC payback or delivery payment timing validated when applicable
- [ ] Base + Conservative scenarios modeled
- [ ] Top 2-3 sensitivity drivers identified
- [ ] Cross-validated with Operations (capacity/headcount) and Commercial (acquisition, sales, or partner costs) where relevant

**Handoff Decision:**

**If initial model is sufficient** (early-stage, low complexity):

Choose the receiving owner from the scope of the model. A product feature can enter the product backlog; an offer, service, or delivery project does not need a product epic.

| Scope | Next owner | Decision to make |
|---|---|---|
| Product offering or feature | @product-strategist | Review business case and prioritize relevant product work |
| Service offering or offer-level commercial plan | @commercial-lead | Review pricing, sales channel, partner assumptions, and offer GTM |
| Specific delivery project | @delivery-lead | Review project scope, effort, margin, and delivery plan |
| Portfolio-wide business case or financing | @business-analyst or @finance-director, according to ownership | Consolidate the case or validate financing assumptions; route an investment decision to @human |

```markdown
### ORCHESTRATION HANDOFF
**Current mode**: ideas  
**Task completed**: Yes  
**Next recommended agent**: [Choose the one scope owner from the table above]
**Next task**: "Review the business case and take the scope-specific decision described above"
**Priority**: High
```

**If detailed projection needed** (fundraising, complex modeling):
```markdown
### ORCHESTRATION HANDOFF
**Current mode**: ideas  
**Task completed**: Partial  
**Next recommended agent**: @finance-director  
**Next task**: "Build detailed financial projection with scenarios and sensitivity analysis"  
**Priority**: High

**Finance Director Handoff:**
- Market research data validated: Yes
- Unit economics assumptions documented with sources
- Growth assumptions backed by comparable company data
- Request: projection period suited to the scope, with Base/Best/Downside scenarios
```

---

### Phase 3: Detailed Financial Projection (Optional)

**Agent:** @finance-director  
**Mode:** plan

**Inputs:**
- Initial financial model from Phase 2
- Market research data from Phase 1
- Operations data (`6-operations/tracking/registry.md`)
- Commercial cost and funnel data (for example `4-commercial/marketing/performance/registry.md`) when relevant
- Product roadmap (`2-offerings/products/<offer-slug>/backlog.md`) when modeling product work
- Service definition (`2-offerings/services/<offer-slug>/overview.md`) or delivery project scope (`delivery/projects/<project-slug>/`) when relevant

**Tasks:**
1. Validate data quality (use checklist in finance-director agent)
2. Create detailed projection using `5-financing/templates/projection-template.md`:
   - File: `5-financing/projections/[type]-[period]-[YYYY-MM].md`
   - Add YAML frontmatter (`FIN-TASK-XXX`, relevant scope IDs, owner, confidence); a product epic is needed only for a product feature
3. Build comprehensive models:
   - Revenue model matched to scope (subscription/usage, services, milestones, or project fees)
   - Expense model matched to scope (headcount, infrastructure, delivery capacity, subcontractors, marketing and sales)
   - Cash flow model (monthly granularity, payment timing)
   - Unit economics model (cohort LTV/CAC for recurring offers, or utilization, project margin, and payment terms for services/projects)
4. Validate assumptions against benchmarks:
   - Compare every key metric to industry standards
   - Use comparable sources appropriate to the offer or project; SaaS benchmarks apply only to SaaS models
   - Flag outliers with explanation
5. Model 3 scenarios:
   - **Base Case (50% confidence):** Median assumptions
   - **Best Case (10% confidence):** +20-30% on revenue, -10-15% on costs
   - **Downside (20% confidence):** -30-40% on revenue, +10-20% on costs
6. Sensitivity analysis:
   - Identify top 3-5 drivers (for example CAC/churn for recurring offers or utilization, scope, delivery effort, and payment timing for projects)
   - Calculate sensitivity impact on runway or project cash position and profitability
7. Cross-domain validation:
   - Headcount plan matches Operations registry
   - Commercial spend matches marketing, sales, and partner plans where relevant
   - Product roadmap or delivery schedule aligns with revenue and cost assumptions, as applicable
8. Update financial documents:
   - Link projection in `5-financing/plans.md`
   - Add FIN-TASK-XXX entry to `5-financing/tracking/registry.md`
   - Update key metrics in registry
   - Log change in `5-financing/history/changelog.md`

**Outputs:**
- Detailed financial projection file
- 3 scenarios (Base/Best/Downside) with probabilities
- Sensitivity analysis table
- Benchmark comparison table
- Runway or project cash position, plus funding or working-capital needs where relevant
- Updated financial registry and plans

**Quality Checklist:**
- [ ] All assumptions sourced (market research, benchmarks, or flagged)
- [ ] Revenue model validated against comparable growth rates
- [ ] CAC and churn validated when acquisition or recurring revenue is in scope
- [ ] Applicable unit economics (LTV:CAC or project margin/utilization) benchmarked or flagged with explanation
- [ ] CAC payback or project payment timing validated when applicable
- [ ] Gross margin benchmark appropriate to the model, with exceptions explained
- [ ] Headcount plan synced with Operations registry
- [ ] Commercial spend synced with relevant marketing, sales, and partner plans
- [ ] 3 scenarios modeled (Base/Best/Downside)
- [ ] Sensitivity analysis completed (top 3-5 drivers)
- [ ] Runway or project cash position calculated for all scenarios, as applicable
- [ ] Funding or working-capital needs and timing identified where relevant
- [ ] Cross-domain validation completed
- [ ] Projection linked in Financial Registry with FIN-TASK-XXX
- [ ] Benchmark comparison table included

**Handoff:**
```markdown
### ORCHESTRATION HANDOFF
**Current mode**: plan  
**Task completed**: Yes  
**Financial Task**: [Projection type]

**Files created/modified**:
- `5-financing/projections/[projection-file].md`
- `5-financing/plans.md` - UPDATED
- `5-financing/tracking/registry.md` - UPDATED
- `5-financing/history/changelog.md` - UPDATED

**Data validation**:
- ✅ All assumptions sourced from market research
- ✅ Benchmarks validated against [sources]
- ✅ Cross-domain validation completed
- ⚠️ **Data gaps:** [List any missing data or high-uncertainty assumptions]

**Key Findings**:
- Runway or project cash position: [Base], [Downside]
- Funding or working-capital need, if any: [amount] by [date]
- Top risks: [Risk 1], [Risk 2], [Risk 3]

**Next recommended agent**: [Choose @product-strategist, @commercial-lead, @delivery-lead, the portfolio business/finance owner, or @human according to the scope and decision rights above]
**Next task**: "Review the detailed projection and make the decision for the modeled scope"
**Priority**: High
```

---

## Data Flow Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                      PHASE 1: MARKET RESEARCH                   │
│                      @market-research (ideas)                   │
├─────────────────────────────────────────────────────────────────┤
│ Inputs:                                                         │
│  • Offering, project, or portfolio initiative                   │
│  • Target market hypothesis                                     │
│  • Competitor list                                              │
│                                                                 │
│ Outputs:                                                        │
│  ✓ Market or opportunity size (when relevant)                  │
│  ✓ Pricing and comparable-offer benchmarks                     │
│  ✓ Acquisition/retention benchmarks (when relevant)            │
│  ✓ Service utilization and margin data (when relevant)         │
│  ✓ Growth or project-demand benchmarks                         │
│  ✓ Relevant cost benchmarks                                    │
│                                                                 │
│ Location: 1-ideas/market-research/                             │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
┌─────────────────────────────────────────────────────────────────┐
│                    PHASE 2: BUSINESS ANALYSIS                   │
│                    @business-analyst (ideas)                    │
├─────────────────────────────────────────────────────────────────┤
│ Inputs:                                                         │
│  • Market research reports (Phase 1)                            │
│  • Relevant offer or project scope                              │
│  • Current scope                                                │
│                                                                 │
│ Tasks:                                                          │
│  1. Validate market research data quality                       │
│  2. Build business case                                         │
│  3. Build initial financial model                               │
│  4. Validate assumptions vs. benchmarks                         │
│                                                                 │
│ Outputs:                                                        │
│  ✓ Business case (1-ideas/business-case-[scope].md)           │
│  ✓ Initial financial model (Base + Conservative)               │
│  ✓ Applicable unit economics validation                        │
│  ✓ Go/No-Go recommendation                                     │
│                                                                 │
│ Location: 1-ideas/                                             │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ├─────── Simple case ─────────────────────┐
                         │                                         │
                         └─── Complex case ───┐                   ▼
                                              ▼         Scope owner (see table)
┌─────────────────────────────────────────────────────────────────┐
│              PHASE 3: DETAILED FINANCIAL PROJECTION             │
│                    @finance-director (plan)                     │
├─────────────────────────────────────────────────────────────────┤
│ Inputs:                                                         │
│  • Initial financial model (Phase 2)                            │
│  • Market research data (Phase 1)                               │
│  • Operations data (headcount, costs)                           │
│  • Commercial data (when relevant)                              │
│  • Relevant product roadmap or delivery plan                   │
│                                                                 │
│ Tasks:                                                          │
│  1. Validate data quality (checklist)                           │
│  2. Build detailed revenue/expense/cash flow models             │
│  3. Validate assumptions vs. benchmarks                         │
│  4. Model 3 scenarios (Base/Best/Downside)                      │
│  5. Sensitivity analysis (top 3-5 drivers)                      │
│  6. Cross-domain validation                                     │
│  7. Update financial registry and plans                         │
│                                                                 │
│ Outputs:                                                        │
│  ✓ Detailed projection (5-financing/projections/[file].md)    │
│  ✓ 3 scenarios with probabilities                              │
│  ✓ Sensitivity analysis table                                  │
│  ✓ Benchmark comparison table                                  │
│  ✓ Runway or project cash needs summary                        │
│  ✓ Updated registry (FIN-TASK-XXX)                             │
│                                                                 │
│ Location: 5-financing/                                         │
└────────────────────────┬────────────────────────────────────────┘
                         │
                         ▼
                Scope owner or @human
                   (Go/No-Go decision)
```

---

## Critical Quality Gates

### Gate 1: Market Research Data Quality
**Owner:** @market-research  
**Criteria:**
- [ ] Market or opportunity size calculated with methodology and sources when relevant
- [ ] Pricing benchmarks from comparable offerings or projects with sources
- [ ] CAC, churn, and LTV benchmarks with sources for acquisition or recurring models
- [ ] Utilization, delivery margin, and payment benchmarks for services or projects
- [ ] Growth or demand benchmarks from relevant comparables
- [ ] Relevant cost benchmarks for infrastructure, payroll, tools, and delivery
- [ ] All data points dated and sourced

**If gate fails:** @finance-director flags data gaps → @market-research gathers missing data → re-validate

---

### Gate 2: Assumption Validation
**Owner:** @business-analyst or @finance-director  
**Criteria:**
- [ ] LTV:CAC, CAC payback, and churn validated where applicable; otherwise project margin, utilization, and payment timing validated
- [ ] Growth or demand assumptions realistic vs. comparable offerings or projects
- [ ] Gross margin benchmark matches the offering or delivery model, with exceptions explained
- [ ] Headcount plan synced with Operations
- [ ] Commercial spend synced with relevant marketing, sales, and partner plans

**If gate fails:** Adjust assumptions or flag as high-risk → escalate to the scope owner in the handoff table or @human

---

### Gate 3: Scenario & Sensitivity Analysis
**Owner:** @finance-director  
**Criteria:**
- [ ] Base Case (50% confidence) with median assumptions
- [ ] Best Case (10% confidence) with +20-30% revenue, -10-15% costs
- [ ] Downside (20% confidence) with -30-40% revenue, +10-20% costs
- [ ] Top 3-5 sensitivity drivers identified
- [ ] ±20% impact calculated for each driver
- [ ] Runway or project cash position calculated for all scenarios, as applicable

**If gate fails:** Re-model scenarios → ensure realistic ranges → re-validate

---

## Handoff Summary

| From | To | Trigger | Deliverable |
|------|----|---------| ------------|
| @market-research | @business-analyst | Market research complete | Market research reports with sourced financial data |
| @business-analyst | @product-strategist | Sufficient initial model for a product offering or feature | Business case + initial financial model for product prioritization |
| @business-analyst | @commercial-lead | Sufficient initial model for a service offering or offer-level commercial plan | Pricing, channel, and partner assumptions for offer decisions |
| @business-analyst | @delivery-lead | Sufficient initial model for a specific delivery project | Project scope, effort, margin, and payment assumptions |
| @business-analyst | Appropriate business/finance owner or @human | Sufficient portfolio model | Consolidated case or investment decision, according to decision rights |
| @business-analyst | @finance-director | Complex case (fundraising, detailed modeling) | Initial financial model + validated assumptions |
| @finance-director | Scope owner above or @human | Detailed projection complete | 3 scenarios, sensitivity, relevant benchmarks, cash needs |

---

## Related Documents

- **[Market Research Agent](../agents/market-research.md)** - Market research guidelines
- **[Business Analyst Agent](../agents/business-analyst.md)** - Business analysis workflow
- **[Finance Director Agent](../agents/finance-director.md)** - Financial projection workflow
- **[Financial Modeling Skill](../agents/skills/financial-modeling/SKILL.md)** - Modeling and validation standards
- **[Projection Template](../../5-financing/templates/projection-template.md)** - Standard projection format
- **[Responsibility Matrix](./agent-responsibility-matrix.md)** - Agent responsibilities

---

**This workflow ensures all financial projections are realistic, validated, and defensible.**
