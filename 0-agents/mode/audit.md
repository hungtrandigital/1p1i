# Audit Mode — Website Audit

**Version:** v0.1<br>
**Purpose:** Run a repeatable, evidence-based website audit (advisor-first) that produces an “Audit Pack” and optional proposal/estimation.

## Overview

Audit Mode is a specialized workflow for auditing public websites. It coordinates the `audit-*` agents under a single evidence contract:
- The **Evidence Collector** is the only agent allowed to run tools and generate Evidence IDs (E-###).
- All specialist agents must reference Evidence IDs and produce structured Findings IDs (e.g., `SEO-###`, `UX-###`).

## When to Use Audit Mode

Use Audit Mode when:
- You need to audit any public website (as advisor/agency)
- Goals/KPIs are unclear and must be inferred (“Advisor Mode”)
- You want a consistent output that can become a proposal/estimate

## Allowed Actions

- Run read-only browser automation tools via `0-agents/agents/skills/chrome-devtools/scripts/` (Collector only)
- Create evidence artifacts under `shared/assets/`
- Produce Markdown outputs (Audit Pack + supporting notes)

## Forbidden Actions

- Any intrusion/scanning/exploit attempts (no security testing beyond passive observation)
- Submitting forms, logging in, or performing destructive actions unless explicitly authorized
- Specialist agents running tools directly (must request evidence from Collector)

## Output Locations

- Evidence artifacts:
  - Screenshots: `shared/assets/ui-ux/screenshots/`
  - Audit JSON: `shared/assets/audit/json/`
  - Traces: `shared/assets/audit/traces/`
- Final deliverable:
  - Audit Pack Markdown: `shared/assets/audit/` (choose a client-specific filename)

## Workflow (Recommended)

### 0) Inputs Gate
Collect:
- Website URL(s)
- Market/language
- Constraints (timeline/budget/compliance)
- If goal/KPI not provided: proceed in Advisor Mode (goal hypotheses + validation questions)

### 1) Orchestrate
Use: `0-agents/agents/audit-orchestrator.md`
- Define/derive goals (GOAL-001…) and enforce the output contract.

### 2) Collect Evidence (tools run here only)
Use: `0-agents/agents/audit-collector.md`
- Generate Evidence Gallery (E-###) and store artifacts.

### 3) Specialist Audits (no tools)
Run as needed:
- Content: `0-agents/agents/audit-content.md`
- UX/Conversion: `0-agents/agents/audit-conversion.md`
- SEO: `0-agents/agents/audit-seo.md`
- Performance: `0-agents/agents/audit-performance.md`
- Tech stack: `0-agents/agents/audit-techstack.md`
- Security baseline: `0-agents/agents/audit-security.md`
- Analytics: `0-agents/agents/audit-analytics.md`
- Integrations: `0-agents/agents/audit-integration.md`

### 4) Merge into Audit Pack
Back to orchestrator:
- Fill Findings Log + Solution/Scope + Risks/Next steps

### 5) Optional Commercial Outputs
- Estimate: `0-agents/agents/audit-estimator.md`
- Proposal: `0-agents/agents/audit-proposer.md`
- QA: `0-agents/agents/audit-qa.md`

## Success Criteria

- Every critical/high finding has Evidence ID(s)
- Goals are explicit (or clearly stated as hypotheses + assumptions)
- Output is reproducible: same steps, same folders, consistent IDs
