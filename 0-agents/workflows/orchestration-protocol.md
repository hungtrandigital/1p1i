# Orchestration Protocol

This protocol defines how the parent agent coordinates specialist agents on every supported platform.

## Core principles

1. The repository and its canonical files are the source of truth.
2. The parent owns task decomposition, delegation, conflict prevention, waiting, and final synthesis.
3. A canonical handle such as `@product-strategist` maps to the registered runtime profile `role-product-strategist`.
4. Writing a handle or handoff in prose does not invoke an agent. Delegation is complete only after the host creates a subagent run and returns its result.
5. Subagents receive bounded scopes and do not recursively spawn other subagents.
6. Never assign two agents to edit the same file concurrently.
7. Stop after two rejected review cycles and escalate the unresolved decision to the user.

## Task validation

Use `role-product-strategist` before work only for a new product, product feature, experiment, or material product scope change that needs requirements, success metrics, or backlog placement. Use `role-commercial-lead` for a new service offering, sales process, partner network, or offer-level GTM strategy. Use `role-delivery-lead` for a particular delivery engagement.

Routine maintenance, agent configuration, documentation repair, diagnosis, tests, and small fixes do not need a fabricated epic or product-strategy gate. Service and delivery work does not need a fabricated product epic either. Attach work to an existing item, `offer_id`, `project_id`, `system_id`, or `scope: portfolio` as relevant.

## Sequential work

Use sequential delegation when one result is an input to the next. Common chains include:

- market research → product strategy → architecture → implementation → review
- business analysis → product strategy → finance or marketing
- service definition → commercial plan → delivery feasibility → project handoff
- opportunity or partner referral → accepted project scope → delivery → acceptance
- UX specification → visual direction/assets → implementation → review
- website evidence collection → parallel audit analysis → estimate → proposal → QA

Pass concrete outputs and file references into the next task. The parent waits at each dependency boundary.

## Parallel work

Use parallel subagents only for independent work:

- separate frontend and backend investigation;
- market, business, and financial analysis;
- independent website-audit specialties after Evidence IDs exist;
- implementation and documentation analysis when they do not edit the same files.

Before spawning, state each scope, inputs, allowed files, and merge point. The parent resolves conflicts and performs the integration.

## Review

Non-trivial implementation should finish with `role-code-reviewer`. Repository documentation placement or link changes should use `role-docs-guardian`. Review agents return findings to the parent; they do not silently rewrite an executor's files unless the user explicitly requested review-and-fix and the role permits edits.

## Website audit constraint

Only `role-audit-collector` gathers new website evidence. Other audit roles analyze cited Evidence IDs. The parent, not `role-audit-orchestrator` as a nested worker, coordinates the one-level specialist graph.

## Escalation

Escalate when instructions conflict materially, required authorization is missing, the decision is outside the requested scope, or two review cycles fail.

```markdown
@human — ESCALATION REQUIRED
Issue: [brief description]
Options considered: [A, B, C]
Recommendation: [recommended option and reason]
Decision needed: [one concrete question]
```
## Handoff schema

Use this block for persisted multi-step work. Ordinary Q&A need not include it.

```markdown
### ORCHESTRATION HANDOFF

**Current mode**: [chat|ideas|plan|code|execution|review|fix|deliver|boost|refactor|audit]
**Task completed**: [Yes/No/Partial]
**Task ID / checkpoint**: [stable ID and canonical history link]
**Done / not done**: [separate lists]
**Commit / push**: [actual SHA/state, or not committed/not pushed]
**Review / deployment**: [evidence and actual stage]
**Deliverable**: [short description]
**Files created/modified**: [paths or None]
**Skills used**: [skill names or None]
**Agents actually invoked**: [role IDs or None]
**Verification**: [commands/results or N/A]
**Docs updated**: [paths or None]
**Next recommended role**: [role-* / human / None]
**Next task**: [description or None]
**Blockers**: [None or list]
```
