# Portfolio and Delivery Workspace

This repository is a reusable starting point for documenting ideas, offerings, delivery projects, software systems, commercial work, operations, monitoring, and governance. It does not represent a specific organization, client, product, or active project.

## Start an independent project

Keep the source workspace unassigned. Start each idea in its own folder with its own Git repository. Keep project research, prototypes, deployment settings and delivery records there. Store credentials in the project's secret store.

**Copy and rename a folder.** From the source repo, run `git archive --format=zip --output=../starter.zip HEAD`. Extract the ZIP into an empty folder, rename that folder for the project, then run `git init -b main` inside it. You can also use **Code → Download ZIP** on GitHub. The archive includes the committed files and dotfolders such as `.agents` and `.github`. Copying the source folder itself would also copy its hidden `.git` directory and push destination.

**Start from Git in an empty folder.** Open a terminal in the new folder. Replace `<starter-url>` with the Git URL or absolute path of the source repository. These commands import its current files and create the project's own first commit.

```sh
git init -b main
git fetch --depth=1 --no-tags "<starter-url>" main
git restore --source=FETCH_HEAD --staged --worktree -- .
git commit -m "Initialize project workspace"
```

Run `git remote -v` in the new project. It should print nothing. When the project has its own remote repository, use `git remote add origin "<new-project-url>"` there. Open that folder as the editor workspace and record the first idea under `1-ideas/`. Set the scope in `shared/context/current-scope.md` when confirmed.

## Start here

1. Read [AGENTS.md](AGENTS.md) for the shared agent workflow and identity rules.
2. Read [INDEX.md](INDEX.md) before creating, moving, or naming files.
3. Record an established scope in [current-scope.md](shared/context/current-scope.md). Leave it explicitly unassigned in a fresh clone.
4. Use the README or template in the destination folder before adding a real artifact.

## Repository map

- [0-agents/](0-agents/) — AI roles, workflows, modes, and skills
- [1-ideas/](1-ideas/README.md) — discovery, research, and early planning
- [2-offerings/](2-offerings/README.md) — repeatable products and services
- [3-technical/](3-technical/README.md) — shared technical guidance
- [systems/](systems/README.md) — software source code owned here
- [4-commercial/](4-commercial/README.md) — marketing, sales, partners, and offer GTM
- [5-financing/](5-financing/README.md) — financial planning and projections
- [6-operations/](6-operations/README.md) — operating procedures and organizational records
- [7-monitoring-and-analytics/](7-monitoring-and-analytics/README.md) — cross-domain monitoring and analysis
- [delivery/](delivery/README.md) — specific delivery engagements and templates
- [8-governance/](8-governance/README.md) — decisions, risks, changes, reviews, and work tracking
- [shared/](shared/README.md) — shared context, assets, and document templates
- [archives/](archives/README.md) — retained historical material

The folder structure and sample placeholders are operating scaffolding only. Derive project identity from confirmed scope, never from this repository or its examples.
