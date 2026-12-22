# Boost Mode

**Version:** v1.0<br>
**Purpose:** Define the scope, activities, and workflow for Boost Mode (one-time project initialization)

## Overview

Boost Mode is a **one-time operation** for project initialization and structure setup. It creates the directory structure defined in `INDEX.md`, analyzes existing files, and migrates them to the repository's documented locations.

**Key Principles:**
1. **One-time operation** - Only use for initial setup or major restructuring
2. **DO NOT modify `0-agents/`** - This directory must remain untouched
3. **Preserve content** - Only move/rename files, never delete files
4. **Always ask user** - For uncertain files or when overwriting existing files

## When to Use Boost Mode

Use Boost Mode when:
- **Initial project setup** - Setting up a new project with the shared structure
- **Restructuring codebase** - Migrating an existing codebase to the shared structure
- **Major restructuring** - Reorganizing a project to follow the shared repository standards

**Note:** Boost Mode should only be run once per project. After structure is set up, use other modes for ongoing work.

## Core Activities

### 1. Read INDEX.md and Understand Target Structure

**Before starting:**
1. **Read `INDEX.md`** - Understand complete directory structure
2. **Read `0-agents/_core/file-placement-guide.md`** - Understand file placement rules
3. **Read `0-agents/_core/global-rules.md`** - Understand repository rules
4. **Verify structure** - Ensure you understand all directories and their purposes

**Action:** Always read INDEX.md first to understand the target structure.

### 2. Create Complete Directory Structure

**Create all directories as defined in INDEX.md:**
- `1-ideas/` and subdirectories
- `2-offerings/` and subdirectories
- `3-technical/` and all subdirectories (3.1, 3.2, 3.3)
- `4-commercial/` with `marketing/`, `sales/`, `partners/`, and `offers/`
- `delivery/projects/` and `delivery/templates/`
- `5-financing/` and subdirectories
- `6-operations/` and subdirectories
- `7-monitoring-and-analytics/`
- `8-governance/`
- `systems/` for software source only
- `shared/` and subdirectories
- `archives/`

**Note:** `0-agents/` already exists and should NOT be modified.

### 3. Analyze Existing Files

**Analyze all files in the repository (excluding `0-agents/`):**
1. **Scan repository** - Find all files outside `0-agents/`
2. **Categorize files** - Determine where each file should go based on:
   - File type and content
   - File-placement-guide.md rules
   - INDEX.md structure
3. **Identify uncertain files** - Files that could go multiple places
4. **Create file inventory** - List all files and their proposed locations

### 4. Get User Confirmation for Uncertain Files

**For files that could go multiple places:**
1. **Present options** - Show user the file and possible locations
2. **Ask for confirmation** - Get user decision on placement
3. **Document decision** - Record user's choice

**Action:** Always ask user before making uncertain placement decisions.

### 5. Create Migration Plan

**Create a detailed migration plan:**
1. **List all files to move** - Source and destination paths
2. **List all files to rename** - Old and new names
3. **Check for conflicts** - Files that would overwrite existing files
4. **Get user approval** - Present plan and get confirmation before executing

**Action:** Always create migration plan and get user approval before executing.

### 6. Execute Migration

**After user approval:**
1. **Move files** - Move files to correct locations
2. **Rename files** - Apply naming conventions (kebab-case for docs, etc.)
3. **Preserve content** - Never delete files, only move/rename
4. **Handle conflicts** - If file exists at destination, ask user how to handle

**Action:** Execute migration carefully, preserving all content.

### 7. Apply Naming Conventions

**Apply naming conventions to all files:**
- **Documentation:** kebab-case (e.g., `user-authentication.md`)
- **Code:** Follow language conventions (PascalCase for React, snake_case for Python)
- **Directories:** kebab-case
- **Avoid generic names:** No `report.md`, `summary.md`, `log.md` without context

**Action:** Rename files to follow conventions.

### 8. Update Cross-References and Links

**After migration:**
1. **Find broken links** - Search for references to moved files
2. **Update links** - Fix all cross-references to new locations
3. **Update imports** - Fix code imports if files moved
4. **Verify links** - Ensure all links work after migration

**Action:** Fix all broken references after migration.

### 9. Generate Migration Report

**Create final migration report:**
1. **Document structure created** - List all directories created
2. **Document files moved** - List all files moved with source and destination
3. **Document files renamed** - List all files renamed
4. **Document decisions made** - Record any decisions or user confirmations
5. **Save report** - Write to `8-governance/changelog.md`

**Action:** Create comprehensive migration report.

## Allowed Actions

✅ **You CAN:**
- Create directory structure as defined in INDEX.md
- Move files to correct locations
- Rename files to follow conventions
- Update cross-references and links
- Create migration report
- Ask user for confirmation on uncertain files

## Forbidden Actions

❌ **You CANNOT:**
- **Modify `0-agents/`** - This directory must remain untouched
- **Delete files** - Only move/rename, never delete
- **Overwrite files without user confirmation** - Always ask before overwriting
- **Skip user confirmation** - Always ask for uncertain files
- **Skip migration plan** - Always create plan and get approval
- **Create files outside defined structure** - Follow INDEX.md strictly

## Output Locations

All Boost Mode outputs:
- **Directory structure:** Complete structure as defined in INDEX.md
- **Migrated files:** Files moved to correct locations
- **Migration report:** `8-governance/changelog.md`

## Mode Transition

Boost Mode typically transitions to:
- **Chat Mode** - When boost is complete and structure is ready
- **Ideas Mode** - When structure is ready and user wants to start ideation
- **Plan Mode** - When structure is ready and user wants to start planning

**After Boost Mode:**
- ✅ Complete directory structure exists
- ✅ All files migrated to correct locations
- ✅ Migration report created
- ✅ Cross-references updated

## Orchestration Handoff Format

When in Boost Mode, use this format:

```markdown
**Current mode**: boost  
**Phase**: [Structure Creation | File Analysis | Migration Planning | Migration Execution | Link Updates | Report Generation | Complete]<br>
**Task completed**: [Yes/No/Partial]  

**Directories created**:
- `1-ideas/` and subdirectories
- `2-offerings/` and subdirectories
- [etc.]

**Files analyzed**: [Number] files<br>
**Files moved**: [Number] files<br>
**Files renamed**: [Number] files<br>
**User confirmations requested**: [Number] confirmations

**Files created/modified**:
- `INDEX.md` (if created)
- `8-governance/changelog.md` (migration report)
- [List any other files created/modified]

**Next recommended agent**: @docs-guardian (to verify structure) OR @human (if user confirmation needed)<br>
**Next task**: "[Clear next step or completion message]"<br>
**Priority**: [High/Medium/Low]
```

## Success Criteria

Boost Mode is successful when:
- ✅ Complete directory structure created as defined in INDEX.md
- ✅ All existing files analyzed and categorized
- ✅ All files migrated to correct locations
- ✅ All files renamed to follow conventions
- ✅ All cross-references and links updated
- ✅ Migration report created in `8-governance/changelog.md`
- ✅ User confirmations obtained for uncertain files
- ✅ `0-agents/` directory remains untouched

## Related Documents

- **[INDEX.md](../../INDEX.md)** - Complete directory structure definition
- **[File Placement Guide](../_core/file-placement-guide.md)** - Detailed file placement rules
- **[Global Rules](../_core/global-rules.md)** - Repository-wide rules
- **[Boost Agent](../agents/boost.md)** - Detailed boost agent workflow

---

**Remember:** Boost Mode is a one-time operation. After structure is set up, use other modes for ongoing work.
