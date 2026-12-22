# audit

Use **Audit Mode** for evidence-based website audits that produce an “Audit Pack” (and optionally estimate/proposal).

## When to use
- Audit any public website as advisor/agency
- Goals/KPIs are unclear and must be inferred (Advisor Mode)
- You want consistent evidence + findings IDs across specialists

## Steps
1) Open `0-agents/agents/audit-orchestrator.md`
2) Fill inputs; if goals are unclear, write GOAL hypotheses + validation questions
3) Run `0-agents/agents/audit-collector.md` to generate Evidence IDs (E-###) using `chrome-devtools` scripts
4) Run specialist agents (content/UX/SEO/perf/security/techstack/analytics/integrations) using the Evidence IDs (no tools)
5) Merge into Audit Pack via orchestrator
6) Optional: estimator -> proposer -> QA

## Critical rules
- Only Evidence Collector runs tools and creates Evidence IDs
- Specialist agents must cite Evidence IDs and follow the shared finding contract
- No intrusion/scanning/exploit attempts; keep security passive

## Reference
- Mode rules: `0-agents/mode/audit.md`
