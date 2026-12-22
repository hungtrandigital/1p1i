---
id: MKT-TASK-###
type: task
domain: marketing
offer_ids: [OFF-###]
scope: "-"
project_id: null
parent_id: "-"
related_ids: []
status: planned
owner: "@marketing"
phases: [plan, execution, review]
created: YYYY-MM-DD
updated: YYYY-MM-DD
---

# Campaign Brief Template

Use this template for every new campaign in `4-commercial/marketing/campaigns/<campaign-id>/brief.md` or a channel subfolder. Rebase template-relative links when copying it into a campaign folder.

For portfolio-wide work, set `offer_ids: []` and `scope: portfolio`. For one or more offerings, keep `scope: "-"` and list the real offer IDs.

---

## Campaign Overview

**Campaign Name:** [Name]  
**Channel:** [Meta/Google/LinkedIn/X/Email/etc.]  
**Business outcome:** [Qualified opportunities, retained accounts, or another measurable result]

---

## Campaign Goals

- Goal 1: [Quantified target, e.g., "Reach 50K impressions"]
- Goal 2: [KPI, e.g., "5% CTR"]
- Goal 3: [Business outcome, e.g., "100 qualified leads"]

---

## Target Audience & Segments

- **Persona:** [Shared personas](../personas.md) or offer-specific buyer profile
- **Segment:** [e.g., "Decision makers, Tech startups, 50+ employees"]
- **Demographics:** Age, location, interests
- **Psychographics:** Pain points, motivations, buying signals

---

## Messaging & Creative

**Core Message:** [One-liner]

**Key Copy Points:**
- Copy 1: [Focus, benefit]
- Copy 2: [Differentiation]
- Copy 3: [Social proof/urgency]

**Creative Assets:**
- Ad 1: [Description + link to `assets/[file]`]
- Ad 2: [Description + link]
- Landing page: [Link or brief]

**Brand Alignment:** Confirm consistency with approved brand guidance under `shared/assets/` when available.

---

## Timeline & Budget

**Start Date:** YYYY-MM-DD  
**End Date:** YYYY-MM-DD  
**Duration:** [X weeks/months]  
**Budget:** $[amount]  
**Daily Spend:** $[amount/day]

---

## Success Metrics

| Metric | Target | Actual | Status |
|--------|--------|--------|--------|
| Impressions | - | - | - |
| CTR | -% | -% | - |
| CPA | $- | $- | - |
| Conversions | - | - | - |
| ROAS | -x | -x | - |

---

## Channel-Specific Setup

[Include platform-specific details: targeting options, bidding strategy, audience setup, placements, etc.]

---

## Notes & Learnings

- [Assumptions, risks, dependencies]
- [Learnings from similar past campaigns]

---

## Links

- Registry Entry: [marketing registry](../performance/registry.md)
- GTM Reference: `4-commercial/offers/<offer-slug>/go-to-market.md`
- Assets Folder: `./assets/`
- Results: `./results.md` (post-campaign)

---

*Update this brief weekly during the campaign. Archive results.md after campaign ends.*
