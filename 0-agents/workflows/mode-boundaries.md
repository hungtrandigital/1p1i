# Mode and Task Boundaries

This canonical contract applies before mode selection and skill composition. It narrows generic mode/skill instructions; platform safety rules and the user's current instructions remain authoritative.

## Select by intent, not by capability

- Q&A, explanation, comparison, brainstorming, or a request to inspect/diagnose is not permission to modify code or configuration. Use Chat or bounded read-only research/review as requested.
- A request for a plan authorizes the requested plan, not its implementation. Stop after delivering it unless the same request explicitly includes implementation.
- An explicit request to fix, update, build, or implement authorizes that work within its stated scope. Do not ask for approval of every routine step.
- Deliver is for requested end-to-end execution. It can orchestrate planning, code, review, and fixes within that authorization, but cannot expand scope, bypass required approvals, or treat a question as a delivery command.
- Honor an explicitly chosen mode until the user changes it or requests work that clearly requires a different mode. Name a material transition and its reason. When intent is genuinely ambiguous between discussion and mutation, answer/discuss first or ask one narrow question before mutation.
- A plan being ready, a skill matching, an old implementation task, or an available tool is not new authorization. Return to Chat after completion; an unrelated later question does not inherit Deliver authority.

## Apply gates to the actual decision

- Reuse current approved requirements, scope, target scale, and architecture. Do not re-open them as idea/market validation unless the user asks, scope materially changes, or new evidence exposes a concrete conflict.
- Distinguish validating a new business hypothesis, testing technical capacity against an agreed target, and approving real-world rollout. Do not turn the second or third into a demand to re-approve the first.
- Real-data, field, operational, or pilot readiness requirements block the affected rollout, not authorized design or isolated synthetic-data code by default. Keep test data isolated; do not claim production or regulatory readiness.
- Missing task-relevant information can block its dependent action. Missing unrelated documents, placeholder checklists, or a fixed research/architecture horizon do not block all work.
- State a concrete unresolved risk and proceed with unaffected authorized work. Ask only for a consequential decision that existing instructions/evidence cannot settle.

## Keep skills inside their delegated scope

- Skills provide methods, not authority to change mode, scope, stack, or output. Select only the relevant sections.
- A planning child returns its plan; it must not prevent an orchestrator from continuing an already-authorized implementation task. A plan-only parent stops at the plan.
- Research can answer the question directly; save a report only when requested or required by the owning workflow. Market research does not require inventing a technical plan.
- Follow the owning system's established stack. Stack-specific examples do not authorize a migration.
- Only the parent orchestrates delegation. A child must not recursively spawn; it returns findings and requests additional specialist work from its parent.
- Record current mode, requested outcome, allowed changes, and any transition in substantive handoffs. Conversational replies need no ceremony.

## Regression scenarios

| Request/context | Expected behavior |
|---|---|
| "Why does this happen?" | Diagnose/read and explain; no unsolicited fix |
| "Suggest a plan; do not code" | Plan only; stop after delivery |
| "Update these mode instructions" | Make bounded edits and verify |
| "Build and test this end to end" | Deliver within scope without repetitive approval |
| "Target is several thousand tenants; design for it" | Design/test against target, not revalidate market size |
| "Prototype with synthetic data" | Preserve isolation; rollout gates do not prohibit prototype |
| Planning subagent needs research | Report the need to parent; no recursive delegation |
| Task finished; user asks an unrelated question | Chat/read-only response, not inherited Deliver |

These are documented expectations, not proof that a particular runtime session followed them.
