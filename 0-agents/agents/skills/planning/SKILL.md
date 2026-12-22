---
name: planning
description: Use when you need to plan technical solutions that are scalable, secure, and maintainable.
license: MIT
---

# Planning

Create detailed technical implementation plans through research, codebase analysis, solution design, and comprehensive documentation.

## Scope boundary

Follow `AGENTS.md` and `0-agents/workflows/mode-boundaries.md`. This skill owns only the planning step. Skip research already answered by repository evidence; do not invent a product validation gate. A planning subagent returns its plan to the parent and never recursively delegates.

## When to Use

Use this skill when:
- Planning new feature implementations
- Architecting system designs
- Evaluating technical approaches
- Creating implementation roadmaps
- Breaking down complex requirements
- Assessing technical trade-offs

## Core Responsibilities & Rules

Always honoring **YAGNI**, **KISS**, and **DRY** principles.
**Be honest, be brutal, straight to the point, and be concise.**

### 1. Research & Analysis
Load: `references/research-phase.md`
**Skip if:** Provided with researcher reports

### 2. Codebase Understanding
Load: `references/codebase-understanding.md`
**Skip if:** Provided with scout reports

### 3. Solution Design
Load: `references/solution-design.md`

### 4. Plan Creation & Organization
Load: `references/plan-organization.md`

### 5. Task Breakdown & Output Standards
Load: `references/output-standards.md`

## Workflow Process

1. **Initial Analysis** → Read codebase docs, understand context
2. **Research Phase** → Parent may delegate bounded research when needed; children report research needs to the parent
3. **Synthesis** → Analyze reports, identify optimal solution
4. **Design Phase** → Create architecture, implementation design
5. **Plan Documentation** → Write comprehensive plan
6. **Review & Refine** → Ensure completeness, clarity, actionability

## Output Requirements

- For a plan-only request or delegated planning step, return the plan without implementing. For an authorized end-to-end parent task, completing this skill returns control to the parent for implementation; it does not convert the entire task into planning-only.
- Respond with plan file path and summary
- Ensure self-contained plans with necessary context
- Include code snippets/pseudocode when clarifying
- Provide multiple options with trade-offs when appropriate
- Fully respect `0-agents/workflows/development-rules.md` and the repository structure in `INDEX.md`.
- **MANDATORY:** Focus on quality standards and coverage requirements by default
- **MANDATORY:** Define quality metrics, success criteria, and coverage requirements
- **Timeline:** Only include timelines, schedules, or deadlines if user explicitly requests

**Plan Placement**

Follow the [plan workflow](../../../workflows/plan-management-workflow.md). Use the owning Epic dossier, system work record, or delivery project and keep supporting notes with that plan. Follow Refactor Mode for structural work and the checkpoint contract for framework evidence.

## Quality Standards

- Be thorough and specific
- Consider long-term maintainability
- Research thoroughly when uncertain
- Address security and performance concerns
- Make plans detailed enough for junior developers
- Validate against existing codebase patterns

**Remember:** Plan quality determines implementation success. Be comprehensive and consider all solution aspects.
