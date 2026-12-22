# 0. AI Agents & Workflows

## Purpose

This section contains AI agent configurations, workflows, modes, and skills that support the project lifecycle. These agents can assist with various aspects of development, planning, marketing, and operations.

`AGENTS.md` at the repository root is the shared runtime entrypoint for Codex, Claude Code, and GitHub Copilot. The files here are canonical; platform-specific agent and skill profiles are thin discovery adapters and must not fork this process.

## Navigation

### Core Configuration

- **[_core/](_core/)** - Core agent configuration files
  - [global-rules.md](_core/global-rules.md) - Global rules for all agents
  - [hpo.md](_core/hpo.md) - Role and placement routing summary

### Agents

- **[agents/](agents/)** - Individual agent definitions
  - [boost.md](agents/boost.md) - Project structure organizer agent (one-time setup)
  - [business-analyst.md](agents/business-analyst.md) - Business analysis agent
  - [code-reviewer.md](agents/code-reviewer.md) - Code review agent
  - [commercial-lead.md](agents/commercial-lead.md) - Sales, partner, and offer-level GTM coordination
  - [creative-director.md](agents/creative-director.md) - Creative direction agent
  - [devops.md](agents/devops.md) - DevOps agent
  - [delivery-lead.md](agents/delivery-lead.md) - Client and internal delivery projects
  - [docs-guardian.md](agents/docs-guardian.md) - Documentation management agent
  - [fullstack-engineer.md](agents/fullstack-engineer.md) - Full-stack development agent
  - [graphics-designer.md](agents/graphics-designer.md) - Graphics design agent
  - [market-research.md](agents/market-research.md) - Market research agent
  - [marketing-expert.md](agents/marketing-expert.md) - Marketing expert agent
  - [product-strategist.md](agents/product-strategist.md) - Product strategy agent
  - [system-architecture.md](agents/system-architecture.md) - System architecture agent
  - [ui-ux-designer.md](agents/ui-ux-designer.md) - UI/UX design agent
  - **[skills/](agents/skills/)** - Agent skills library (technical capabilities)

### Modes

- **[mode/](mode/)** - Agent operating modes
  - [README.md](mode/README.md) - Mode overview and quick reference
  - [chat.md](mode/chat.md) - Chat mode (default): general conversation, Q&A, informal discussion
  - [boost.md](mode/boost.md) - Boost mode: project initialization and structure setup (one-time)
  - [ideas.md](mode/ideas.md) - Ideas mode: research, validation, early-stage analysis
  - [plan.md](mode/plan.md) - Plan mode: requirements, architecture, specifications
  - [execution.md](mode/execution.md) - Execution mode: strategic/creative execution (designs, marketing assets, content)
  - [code.md](mode/code.md) - Code mode: technical implementation (code, tests, infrastructure)
  - [review.md](mode/review.md) - Review mode: quality assurance, validation, compliance
  - [fix.md](mode/fix.md) - Fix mode: issue resolution, bug fixes, problem-solving
  - [deliver.md](mode/deliver.md) - Deliver mode: autonomous full task delivery (orchestrates all modes)

### Workflows

- **[workflows/](workflows/)** - Workflow definitions
  - [primary-workflow.md](workflows/primary-workflow.md) - Main workflow orchestration
  - [orchestration-protocol.md](workflows/orchestration-protocol.md) - Agent orchestration protocol
  - [skill-composition.md](workflows/skill-composition.md) - Cross-platform child-skill composition rules
  - [development.md](workflows/development.md) - Development workflow
  - [development-rules.md](workflows/development-rules.md) - Development rules and guidelines
  - [creative.md](workflows/creative.md) - Creative workflow
  - [commercial.md](workflows/commercial.md) - Offer-level GTM, marketing, sales, and partner workflow
  - [financing.md](workflows/financing.md) - Financing workflow
  - [documentation-management.md](workflows/documentation-management.md) - Documentation workflow

## Usage

1. **Configure Agents** - Set up agent definitions in [agents/](agents/)
2. **Define Workflows** - Create workflows in [workflows/](workflows/)
3. **Select Modes** - Choose appropriate modes from [mode/](mode/)
4. **Activate Skills** - Agents can activate skills from [agents/skills/](agents/skills/) as needed
5. **Delegate Real Work** - Map canonical `@role` hints to the platform profile `role-role`, invoke it through the host subagent mechanism, wait, and synthesize the result

## Related Sections

- **[1-ideas/](../1-ideas/README.md)** - Agents can assist with ideation and research
- **[2-offerings/](../2-offerings/README.md)** - Product and service offering definitions
- **[3-technical/](../3-technical/README.md)** - Technical agents support implementation
- **[4-commercial/](../4-commercial/README.md)** - GTM, marketing, sales, and partner coordination
- **[delivery/](../delivery/README.md)** - Specific delivery projects
- **[5-financing/](../5-financing/README.md)** - Agents can assist with financial planning

---

*This section enables AI-assisted project management and development workflows.*

