# Agent Modes

**Version:** v3.1

## Overview

Agent Modes define the operational context and scope of work for AI agents in the project. Each mode has specific activities, allowed actions, and output locations. Agents must operate within the appropriate mode for the task.

## The Eleven Modes (ten general modes and Audit)

### 0. [Chat Mode](chat.md) (Default)
**Purpose:** General conversation, Q&A, informal discussion
**When:** Casual chat, questions, clarifications, no specific task
**Output:** None (conversation only, except `shared/context/current-scope.md`)

### 1. [Ideas Mode](ideas.md)
**Purpose:** Exploration, research, validation, and early-stage analysis
**When:** Starting new projects, conducting research, validating business cases
**Output:** `1-ideas/`, business cases, initial plans

### 2. [Plan Mode](plan.md)
**Purpose:** Strategic planning, requirements, architecture, specifications
**When:** Creating roadmaps, writing requirements, designing architecture, planning strategies
**Output:** `2-offerings/`, `delivery/projects/`, `3-technical/3.1-system-foundation/`, `4-commercial/`, `5-financing/`, brand guidelines

### 3. [Code Mode](code.md)
**Purpose:** Technical implementation and tests in the owning system.
**When:** The user requests code/implementation, not merely advice or a plan.
**Output:** Code, tests, and relevant technical documentation. See [Code Mode](code.md).

### 4. [Execution Mode](execution.md)
**Purpose:** Strategic/creative execution - designs, marketing assets, content
**When:** Creating designs, writing marketing copy, creating creative assets
**Output:** `shared/assets/`, `4-commercial/marketing/copy/`, `4-commercial/marketing/creatives/`, `5-financing/pitches/visuals/`

### 5. [Review Mode](review.md)
**Purpose:** Quality assurance, validation, compliance checking
**When:** Reviewing code, designs, documentation, conducting retrospectives
**Output:** Review reports, retrospectives, quality assessments

### 6. [Fix Mode](fix.md)
**Purpose:** Issue resolution, bug fixes, problem-solving
**When:** Fixing bugs, resolving issues, addressing problems
**Output:** Fixed code, updated tests, changelog entries

### 7. [Boost Mode](boost.md)
**Purpose:** Project initialization and structure setup (one-time)
**When:** Initial project setup, restructuring a messy codebase, or migration to the shared structure
**Output:** Complete directory structure, migrated files, updated references

### 8. [Deliver Mode](deliver.md)
**Purpose:** Autonomous full task delivery - end-to-end execution without human intervention
**When:** Complete task delivery, following plans/guides, autonomous execution until 100% complete
**Output:** Complete deliverables (varies by task - code, designs, documentation, etc.)

### 9. [Refactor Mode](refactor.md)
**Purpose:** Adapt shared workflow standards to an existing project without major restructuring
**When:** An existing project wants the common process while preserving its current structure
**Output:** Approved mapping in `refactoring/plan.md`, an implementation plan when needed, updated canonical agent contracts and documentation

## Specialized Modes

### [Audit Mode](audit.md)
**Purpose:** Evidence-based website audits (advisor-first) that produce an “Audit Pack”
**When:** Auditing public websites; goals/KPIs may be inferred and validated
**Output:** Evidence artifacts in `shared/assets/` and an Audit Pack Markdown under `shared/assets/audit/`

## Mode Selection

Follow [mode/task boundaries](../workflows/mode-boundaries.md). Select by user intent before task type. Readiness permits a transition only within an already-authorized outcome; otherwise deliver the requested answer/plan and stop.

Agents should select the appropriate mode based on:
- **Task Type:** What type of work is being done?
- **Current Phase:** Where is the project in its lifecycle?
- **Deliverable Type:** What is being created or reviewed?

## Mode Transitions

The following flow describes possible transitions, not automatic authorization. A plan-only or read-only task stops at its requested output; a requested end-to-end task may continue within scope.

Modes typically transition in this flow:

```
Chat Mode (Default)
     │
     ├─→ Boost Mode (one-time initialization)
     │        │
     │        └─→ Chat Mode (after structure is ready)
     │
     ├─→ Ideas Mode → Plan Mode → Execution Mode → Review Mode
     │                        │         │              ↓
     │                        │              │
     │                        └──────────────┘
     │        ↑                                        ↓
     │        └────────────────────────────────────────┘
     │
     ├─→ Fix Mode (can enter from any mode for issue resolution)
     │        │
     │        └─→ Review Mode (after fix is complete)
     │
     ├─→ Deliver Mode (autonomous full delivery)
     │        │
     ƒ",        ƒ""ƒ"?ƒ+' Orchestrates: Plan ƒ+' Execution ƒ+' Review ƒ+' Fix
     │        │        (loops until 100% complete)
     │        │
     │        └─→ Chat Mode (when 100% complete)
     │
     ├─→ Refactor Mode (adapt the shared process to an existing project)
     │        │
     │        ├─→ Analysis → Mapping → Planning → Confirmation
     │        │        │
     │        │        └─→ Update Agents → Implementation → Deliver
     │        │
     │        └─→ Chat Mode (when refactoring complete)
     │
     └─→ Any Mode (when user requests structured work)
```

- **Chat → Boost:** When user wants to initialize new project or restructure existing codebase
- **Boost → Chat:** When boost is complete and structure is ready
- **Boost → Ideas:** When structure is ready and user wants to start ideation
- **Boost → Plan:** When structure is ready and user wants to start planning
- **Chat → Any Mode:** When user requests file creation, modification, or structured work
- **Ideas → Plan:** When ideas are validated and ready for planning
- **Plan → Execution:** When creative/strategic plans are ready (brand guidelines, marketing strategy, pitch deck outline)
- **Plan → Code:** When task-relevant requirements, system architecture, and contracts are ready for a software change
- **Execution → Review:** When creative assets are ready for Creative Director approval
- **Execution → Code:** When designs are ready for frontend implementation
- **Code → Review:** When code is ready for Code Reviewer
- **Review → Code:** When reviews require code fixes
- **Review → Execution:** When reviews require design/content fixes
- **Review → Plan:** When reviews reveal planning gaps
- **Any → Fix:** When issues need resolution
- **Fix → Code:** When fix requires significant code work
- **Fix → Execution:** When fix requires design/content work
- **Fix → Review:** When fix is complete and needs review
- **Any → Ideas:** When gaps require research
- **Any → Chat:** When conversation is needed or task is complete
- **Chat → Deliver:** When user requests full autonomous delivery of a task
- **Deliver → (orchestrates):** Automatically orchestrates Plan, Execution, Code, Review, Fix modes as needed
- **Deliver → Chat:** When delivery is 100% complete
- **Chat → Refactor:** When an existing project wants to adopt the shared workflow standards
- **Refactor → Deliver:** When refactoring plan is ready for execution
- **Refactor → Chat:** When refactoring is complete

## Mode Rules

### General Rules
- ✅ Agents must operate within the appropriate mode
- ✅ Mode must be declared in orchestration handoff
- ✅ Mode determines allowed actions and output locations
- ✅ Mode transitions should be logical and documented

### Mode-Specific Rules
- See individual mode documentation for specific rules:
  - [Chat Mode Rules](chat.md#allowed-actions) - Default mode for conversation
  - [Ideas Mode Rules](ideas.md#allowed-actions)
  - [Plan Mode Rules](plan.md#allowed-actions)
  - [Code Mode Rules](code.md#allowed-actions) - Authorized technical implementation
  - [Execution Mode Rules](execution.md#allowed-actions) - Strategic/creative execution
  - [Review Mode Rules](review.md#forbidden-actions)
  - [Fix Mode Rules](fix.md#allowed-actions) - Issue resolution
  - [Boost Mode Rules](boost.md#allowed-actions) - Project initialization (one-time)
  - [Deliver Mode Rules](deliver.md#allowed-actions) - Autonomous full delivery
  - [Refactor Mode Rules](refactor.md#forbidden-actions) - Adapt the shared process to existing projects

## Orchestration Handoff

All agents must declare their current mode in the orchestration handoff:

```markdown
**Current mode**: [chat|ideas|plan|code|execution|review|fix|boost|deliver|refactor|audit]
```

**Note:** Chat Mode is the default mode when no specific task is requested. Agents should use Chat Mode for general conversation and transition to structured modes when the user requests file creation, modification, or structured work.

## Related Documents

- **[Global Rules](../_core/global-rules.md)** - Repository-wide rules including mode definitions
- **[Primary Workflow](../workflows/primary-workflow.md)** - Overall workflow that uses modes
- **[Orchestration Protocol](../workflows/orchestration-protocol.md)** - How agents coordinate
- **[Agent Definitions](../agents/)** - Individual agent configurations

## Quick Reference

| Mode | Primary Activities | Output Location | Typical Agents |
|------|-------------------|-----------------|----------------|
| **Chat** (Default) | Conversation, Q&A, scope finalization | None (conversation only, except `shared/context/current-scope.md`) | Any agent |
| **Ideas** | Research, validation, business cases | `1-ideas/` | Market Research, Business Analyst |
| **Plan** | Requirements, architecture, strategies, brand guidelines | `2-offerings/`, `3-technical/3.1-system-foundation/`, `4-commercial/offers/<offer-slug>/go-to-market.md` | Product Strategist, Commercial Lead, Delivery Lead, System Architecture, Creative Director |
| **Code** | Authorized implementation, tests, infrastructure | Owning system and technical docs | Fullstack Engineer, Code Reviewer |
| **Execution** | Designs, marketing assets, content, creative deliverables | `shared/assets/`, `4-commercial/marketing/copy/`, `4-commercial/marketing/creatives/` | UI/UX Designer, Graphics Designer, Marketing Expert |
| **Review** | Code review, QA, retrospectives | Review reports, `8-governance/` | Code Reviewer, Creative Director, Docs Guardian |
| **Fix** | Bug fixes, issue resolution, problem-solving | `systems/<system-slug>/`, changelog | Fullstack Engineer |
| **Boost** | Project initialization, structure setup (one-time) | Complete directory structure, migrated files | Boost Agent |
| **Deliver** | Autonomous full task delivery | Varies by task (code, designs, docs, etc.) | Orchestrates all agents |
| **Refactor** | Adapt the shared process to an existing project | `refactoring/plan.md`, adapted configs, updated docs | Refactor Agent |
| **Audit** | Website audit (evidence + findings) | `shared/assets/audit/` | Audit Orchestrator + Audit Agents |

---

**Remember:** Modes define what you can do, not who you are.
Choose the right mode for the task at hand.
