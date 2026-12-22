---
offer_id: OFF-###
offering_type: product
status: draft
owner: <person or role>
---

# [Offering Name] — Go-to-Market Plan

Copy this template into a sibling `4-commercial/offers/<offer-slug>/go-to-market.md` for a real offering. Use the same stable slug as its definition in [2-offerings/](../../../2-offerings/README.md), and set `offering_type` to product or service. The relative links below work at both locations.

## Table of Contents
- Overview
- Market Positioning
- Sales and Partner Motion
- Launch or Expansion Strategy
- Marketing Channels
- Messaging
- Success Metrics
- Active Campaigns Index
- Related Documents

## Overview

State the target segment, commercial promise, channels, sales process, partner role, and measures for this one offering. Use the [initial GTM hypothesis](../../../1-ideas/marketing/initial-go-to-market-plan.md) as input when relevant.

## Active Campaigns Index
List campaigns linked to this offering. Keep the complete [marketing registry](../../marketing/performance/registry.md) as the campaign source of truth.

| ID | Campaign | Channel | Status | Link |
|----|----------|---------|--------|------|
| MKT-TASK-### | [Campaign Name] | [Channel] | planned | `4-commercial/marketing/campaigns/<campaign-slug>/brief.md` |


## GTM Scale Rules
- Show only campaigns materially related to this offer; put full status in the marketing registry.
- Group campaigns by channel or objective and keep a short TOC if counts grow.
- Assign `MKT-TASK-###` IDs with this `offer_id: OFF-###` or an `offer_ids` list and link to the [cross-domain registry](../../../8-governance/work-items-registry.md).
- Update performance links to [weekly campaign reporting](../../marketing/performance/weekly-dashboard.md).
- Groom weekly; resequence monthly (budget/ROAS); archive quarterly to `archives/YYYY-MM/` with outcomes.

## Market Positioning

### Value Proposition
- *Core value proposition*
- *Unique differentiators*
- *Competitive advantages*

### Target Segments
- *Primary segment*
- *Secondary segments*
- *Link to [shared personas](../../marketing/personas.md) and define offer-specific buyer differences here*

## Sales and Partner Motion

- **Direct sales:** qualification, proposal, owner, and handoff to delivery
- **Partner channels:** referral, resale, co-sell, or delivery-partner responsibilities
- **Pricing basis:** package, subscription, project, or other approved model
- **Delivery handoff:** criteria for opening a `PRJ-###` project

## Launch Strategy

### Pre-Launch
- *Pre-launch activities*
- *Beta testing strategy*
- *Early adopter program*

### Launch Phase
- *Launch activities*
- *Key milestones*

### Post-Launch
- *Growth strategy*
- *Expansion plans*
- *Retention focus*

## Marketing Channels

See shared channel guidance in [marketing/channels/](../../marketing/channels/README.md):
- *Channel 1*
- *Channel 2*
- *Channel 3*

## Messaging

### Core Messages
- *Message 1*
- *Message 2*
- *Message 3*

### Messaging by Channel
- *Channel-specific messaging*

## Success Metrics

See [commercial funnel metrics](../../performance/metrics-glossary.md) and [marketing campaign metrics](../../marketing/performance/metrics-glossary.md):
- *Metric 1*
- *Metric 2*
- *Metric 3*

## Parking Lot (Paused / Future Campaigns)

Campaigns on hold or planned for future quarters. Move back to Active Campaigns Index when ready to launch.

| ID | Campaign | Channel | Reason on Hold | Owner | Notes |
|----|----------|---------|----------------|-------|-------|
| - | [Campaign Name] | [Channel] | Budget pending / Market timing / Resource constraint | @[name] | [Details] |

## Related Documents

- **[Offering Registry](../../../2-offerings/README.md)** - Definition of what is sold
- **[Initial GTM Plan](../../../1-ideas/marketing/initial-go-to-market-plan.md)** - Early-stage hypothesis
- **[Personas](../../marketing/personas.md)** - Shared target audience
- **[Channels](../../marketing/channels/README.md)** - Channel guidance
- **[Marketing Registry](../../marketing/performance/registry.md)** - Campaign work and outcomes
- **[Commercial Metrics](../../performance/metrics-glossary.md)** - Cross-functional funnel definitions
- **[GTM Changelog](../../marketing/history/gtm-changelog.md)** - Version history
- **[Campaign Brief Template](../../marketing/templates/campaign-brief-template.md)** - Campaign structure

---

Keep each copied plan current as the offering and market change. Log major updates with its `OFF-###` ID in [GTM history](../../marketing/history/gtm-changelog.md).
