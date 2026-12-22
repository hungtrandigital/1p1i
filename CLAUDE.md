# Claude Code adapter

@AGENTS.md

## Runtime adapter

`AGENTS.md` is the shared, platform-neutral runtime entrypoint. Follow it and the canonical files under `0-agents/`; do not maintain a second workflow in this file or in ignored local copies under `.claude/workflows/`.

- Project skills: invoke the matching composite adapter in `.claude/skills/<skill>/SKILL.md`. Those adapters route to the same canonical child skills used by Codex and Copilot.
- Project subagents: use Claude Code's `Task` tool with `.claude/agents/role-*.md`. Translate a canonical handoff such as `@docs-guardian` to the registered profile `role-docs-guardian` and actually invoke it when delegation is required.
- A `Task` call is allowed during read-only analysis and plan mode when its prompt is read-only. Do not substitute reading the profile, naming the agent, or describing a future handoff for the required tool call; report delegation only after the child returns evidence.
- Before answering, check the current turn for a completed `Task` result. Without one, report no actual delegation and no child evidence; if `AGENTS.md` requires a role, call `Task` first. The words “simulate,” “routing phase,” and “read-only” do not turn a required Task call into prose-only routing.
- Keep orchestration in the main conversation because Claude Code subagents do not recursively spawn other subagents.
- The seven composite skills named in `AGENTS.md` and the `role-*` agents are the portable repository set. Treat any other discovered local `.claude/skills/*`, non-`role-*` agent, hook, or workflow as legacy user tooling; do not select it unless the user explicitly requests it, and never let it override this process.
- Resolve canonical Epic and system work through `0-agents/workflows/plan-management-workflow.md`. Local add-on plan suggestions are working context only.

## Website audits

Use `website-audit`, `0-agents/mode/audit.md`, and the `role-audit-*` profiles. Only `role-audit-collector` gathers new website evidence and assigns Evidence IDs; analysis roles consume those IDs. Store evidence under repo-root-relative `shared/assets/` paths.

## Script environments

When a selected canonical skill needs a script, resolve the script from its own directory. Use an existing local environment when compatible; do not install globally or mutate authentication/configuration unless the user requested it.

The identity firewall in `AGENTS.md` is mandatory. Neither a clone-folder name nor reusable workflow wording is a project, company, client, or deliverable name.
