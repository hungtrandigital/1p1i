# Skill Composition Rules

These rules make reusable skills behave consistently across Codex, Claude Code, and GitHub Copilot.

0. Apply [mode/task boundaries](mode-boundaries.md). Skills are methods within the current authorized task, not permission to change modes, stack, scope, or output. Child agents do not recursively delegate.
1. Select the smallest set of workflows that fully covers the task. If several domains are genuinely involved, read and combine every matching workflow rather than choosing one arbitrarily.
2. Read each selected canonical instruction file completely before task work. Resolve its relative references, scripts, and assets from the directory containing that canonical file.
3. Resolve repository paths from the current Git root so the same paths work in a renamed copy.
4. Treat host-specific tool names (`Read`, `Write`, `Edit`, `Bash`, `WebFetch`, `WebSearch`, `Task`, and similar labels) as capability labels. Use the equivalent safe tool on the active platform.
5. User instructions, platform safety rules, `AGENTS.md`, and current host-native artifact requirements outrank copied or versioned snapshot guidance.
6. Verify current official documentation before relying on version-sensitive APIs, model IDs, limits, packages, or CLI commands.
7. Do not load or reproduce a bundled resource when its license is missing, restrictive, or incompatible. Use the active platform's licensed native capability instead.
8. Do not install global dependencies, authenticate, deploy, publish, purchase, or mutate an external system unless the user's task authorizes it.
9. Treat scaffold labels and examples as operating material, never project identity. Follow the identity firewall in `AGENTS.md`.
10. When independent specialist work improves the result, use the matching registered `role-*` subagent. A textual `@agent` handoff is not proof that delegation occurred.
11. Treat artifact format and subject matter as separate concerns. For example, a substantive requirements DOCX combines `research-and-planning` for its content with `document-workflows` for authoring and visual QA.
12. Before reporting delegation, verify that the current run contains a completed host subagent result. Never label parent inference, a profile read, or a simulated handoff as child evidence.
