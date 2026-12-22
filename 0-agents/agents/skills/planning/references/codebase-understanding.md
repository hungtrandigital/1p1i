# Codebase Understanding Phase

**When to skip:** If provided with scout reports, skip this phase.

## Core Activities

### Parallel Scout Agents
- Use `/scout:ext` (preferred) or `/scout` (fallback) slash command to search the codebase for files needed to complete the task
- Each scout locates files needed for specific task aspects
- Wait for all scout agents to report back before analysis
- Efficient for finding relevant code across large codebases

### Essential Documentation Review
ALWAYS read these files first:

1. **`0-agents/workflows/development-rules.md`** (IMPORTANT)
   - Development rules and best practices
   - Code quality and security baselines
   - Minimum checklist: `0-agents/_core/global-rules.md` (Minimum Docs Map)

2. **`INDEX.md`** and **`shared/context/current-scope.md`**
   - Repo structure, current scope, and system entrypoints

3. **Architecture & Contracts (MANDATORY for planning)**
   - `3-technical/3.1-system-foundation/design-standards/system-design.md`
   - `3-technical/3.1-system-foundation/architecture/domain-specs.md`
   - `3-technical/3.1-system-foundation/architecture/api-contracts/`

4. **`3-technical/3.1-system-foundation/design-standards/coding-standards.md`**
   - Coding conventions, patterns, and guardrails

5. **UI/UX Guidelines (if frontend work is involved)**
   - Read the relevant UI specification, available brand guidance, and existing system patterns.
   - Read the project's approved brand guidance or design mockups when they apply to the work.

### Environment Analysis
- Review development environment setup
- Analyze dotenv files and configuration
- Identify required dependencies
- Understand build and deployment processes

### Pattern Recognition
- Study existing patterns in codebase
- Identify conventions and architectural decisions
- Note consistency in implementation approaches
- Understand error handling patterns

### Integration Planning
- Identify how new features integrate with existing architecture
- Map dependencies between components
- Understand data flow and state management
- Consider backward compatibility

## Best Practices

- Start with documentation before diving into code
- Use scouts for targeted file discovery
- Document patterns found for consistency
- Note any inconsistencies or technical debt
- Consider impact on existing features
