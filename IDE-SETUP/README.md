# IDE Setup Templates

This folder contains optional Cursor and VS Code settings. The repository also includes a Claude Code adapter at its root.

## Cursor IDE
- Templates: `IDE-SETUP/cursor/.cursor/` + `IDE-SETUP/cursor/.cursorrules`
- Slash commands: /chat (default), /boost, /ideas, /plan, /execution, /code, /review, /fix, /deliver (aligned to modes)
- Global rule: enforces reading INDEX, global rules, modes, and agent workflows
- Usage:
  1) Copy `IDE-SETUP/cursor/.cursor` to project root `.cursor`
  2) Copy `IDE-SETUP/cursor/.cursorrules` to project root as `.cursorrules`
  3) Keep the project's canonical `AGENTS.md` and `0-agents/` available; the Cursor template does not contain a separate agent copy
  4) Adjust `settings.json` if desired

## VS Code
- Templates: `IDE-SETUP/vscode/.vscode/`
- Usage:
  1) Copy `IDE-SETUP/vscode/.vscode` to project root `.vscode` (if exists)
  2) Keep the project's canonical `AGENTS.md` and `0-agents/` available; the VS Code template does not contain a separate agent copy
  3) Adjust `settings.json` for your stack

## Notes
- IDE setup files are kept out of the project root to avoid clutter
- Each IDE user can copy the templates they need
- No direct links to project structure inside the IDE templates beyond the required agent/mode references

## Claude Code

Open the project root with Claude Code. The [Claude instructions](../CLAUDE.md) load the shared workflow from [AGENTS.md](../AGENTS.md). The tracked [agents](../.claude/agents/) and [skills](../.claude/skills/) travel with each copy.
