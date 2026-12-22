param(
    [switch]$SkipCodexDiscovery
)

$ErrorActionPreference = 'Stop'
$script:AssertionCount = 0

function Assert-Condition {
    param(
        [Parameter(Mandatory = $true)][bool]$Condition,
        [Parameter(Mandatory = $true)][string]$Message
    )

    if (-not $Condition) {
        throw "FAIL: $Message"
    }

    $script:AssertionCount++
}

$repoRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$skillNames = @(
    'quality-workflows',
    'research-and-planning',
    'document-workflows',
    'backend-and-platforms',
    'frontend-and-media',
    'agent-platform-configuration',
    'website-audit'
)
$roleNames = @(
    'boost',
    'business-analyst',
    'code-reviewer',
    'commercial-lead',
    'creative-director',
    'delivery-lead',
    'devops',
    'docs-guardian',
    'finance-director',
    'fullstack-engineer',
    'graphics-designer',
    'marketing-expert',
    'market-research',
    'product-strategist',
    'refactor-agent',
    'system-architecture',
    'ui-ux-designer',
    'audit-analytics',
    'audit-collector',
    'audit-content',
    'audit-conversion',
    'audit-estimator',
    'audit-integration',
    'audit-orchestrator',
    'audit-performance',
    'audit-proposer',
    'audit-qa',
    'audit-security',
    'audit-seo',
    'audit-sitemap',
    'audit-techstack'
)

Push-Location -LiteralPath $repoRoot
try {
    $agentsText = Get-Content -LiteralPath 'AGENTS.md' -Raw -Encoding utf8
    Assert-Condition ($agentsText.Contains('PROJECT_RUNTIME_ROUTER_V1')) 'AGENTS runtime marker is missing'
    Assert-Condition ($agentsText.Contains('Translate every canonical handoff')) 'Canonical @role translation rule is missing'
    Assert-Condition ($agentsText.Contains('actual host subagent tool call')) 'Runtime can mistake routing prose for real delegation'
    Assert-Condition ($agentsText.Contains('`research-and-planning` + `document-workflows`')) 'Requirements artifacts do not compose content and artifact skills'
    Assert-Condition ($agentsText.Contains('reconcile every delegation claim with the tool transcript')) 'Runtime lacks transcript-backed delegation verification'

    foreach ($adapterPath in @('CLAUDE.md', '.github/copilot-instructions.md')) {
        $adapterText = Get-Content -LiteralPath $adapterPath -Raw -Encoding utf8
        Assert-Condition ($adapterText.Contains('AGENTS.md')) "$adapterPath does not route to AGENTS.md"
    }
    Assert-Condition ((Get-Content -LiteralPath 'CLAUDE.md' -Raw -Encoding utf8).Contains('`Task` call is allowed during read-only')) 'Claude adapter does not permit read-only Task delegation'
    Assert-Condition ((Get-Content -LiteralPath 'CLAUDE.md' -Raw -Encoding utf8).Contains('completed `Task` result')) 'Claude adapter can fabricate simulated child evidence'
    Assert-Condition ((Get-Content -LiteralPath 'CLAUDE.md' -Raw -Encoding utf8).Contains('non-`role-*` agent')) 'Claude adapter does not quarantine ignored legacy profiles'
    Assert-Condition ((Get-Content -LiteralPath '.github/copilot-instructions.md' -Raw -Encoding utf8).Contains('actual custom-agent invocation')) 'Copilot adapter can report delegation without invoking an agent'
    foreach ($maintenanceRole in @('0-agents/agents/fullstack-engineer.md', '0-agents/agents/devops.md')) {
        $maintenanceText = Get-Content -LiteralPath $maintenanceRole -Raw -Encoding utf8
        Assert-Condition ($maintenanceText -notmatch 'If any (required )?doc is missing or stale: STOP') "$maintenanceRole still blocks on every missing document"
        Assert-Condition ($maintenanceText.Contains('routine')) "$maintenanceRole lacks the routine-maintenance scope exception"
    }

    $scopeText = Get-Content -LiteralPath 'shared/context/current-scope.md' -Raw -Encoding utf8
    $scopeName = [regex]::Match($scopeText, '(?m)^\*\*Name:\*\*[ \t]*([^\r\n]*)').Groups[1].Value.Trim()
    $hasScopeName = $scopeName -and $scopeName -notmatch '^(Not set|Unassigned|TBD|-|<.*>)$'
    $identityFiles = @('README.md', 'INDEX.md', 'CLAUDE.md', '.github/copilot-instructions.md', 'AGENTS.md')
    foreach ($identityFile in $identityFiles) {
        $firstHeading = Get-Content -LiteralPath $identityFile -Encoding utf8 | Where-Object { $_ -match '^# ' } | Select-Object -First 1
        $unconfirmedText = if ($hasScopeName -and $firstHeading) { $firstHeading.Replace($scopeName, '') } else { $firstHeading }
        Assert-Condition ($unconfirmedText -notmatch '(?i)factory|template') "$identityFile has a scaffold-branded primary heading: $firstHeading"
    }
    $readmeText = Get-Content -LiteralPath 'README.md' -Raw -Encoding utf8
    if ($hasScopeName) {
        Assert-Condition ($readmeText.Contains($scopeName)) 'README omits the established current-scope name'
    }
    else {
        $readmeHeading = ($readmeText -split '\r?\n' | Where-Object { $_ -match '^# ' } | Select-Object -First 1)
        Assert-Condition ($readmeHeading -eq '# Portfolio and Delivery Workspace') 'README must use the neutral workspace heading while the scope is unassigned'
    }
    Assert-Condition ((Get-Content -LiteralPath 'INDEX.md' -Raw -Encoding utf8).Contains('Repository folders and agent scaffolding do not define')) 'INDEX lacks the project identity guard'

    foreach ($skillName in $skillNames) {
        $sharedPath = ".agents/skills/$skillName/SKILL.md"
        $claudePath = ".claude/skills/$skillName/SKILL.md"
        Assert-Condition (Test-Path -LiteralPath $sharedPath -PathType Leaf) "Missing shared skill $skillName"
        Assert-Condition (Test-Path -LiteralPath $claudePath -PathType Leaf) "Missing Claude skill $skillName"

        $sharedText = Get-Content -LiteralPath $sharedPath -Raw -Encoding utf8
        $claudeText = Get-Content -LiteralPath $claudePath -Raw -Encoding utf8
        Assert-Condition ($sharedText -match "(?ms)^---\s+name:\s+$([regex]::Escape($skillName))\s+description:\s+.+?\s+---") "Invalid frontmatter for shared skill $skillName"
        Assert-Condition ($claudeText -eq $sharedText) "Claude and shared skill adapters differ for $skillName"

        & git check-ignore -q -- $claudePath
        Assert-Condition ($LASTEXITCODE -ne 0) "Portable Claude skill is ignored: $claudePath"
    }

    foreach ($roleName in $roleNames) {
        $roleId = "role-$roleName"
        $canonicalPath = "0-agents/agents/$roleName.md"
        $codexPath = ".codex/agents/$roleId.toml"
        $claudePath = ".claude/agents/$roleId.md"
        $copilotPath = ".github/agents/$roleId.agent.md"

        Assert-Condition (Test-Path -LiteralPath $canonicalPath -PathType Leaf) "Missing canonical role $roleName"
        foreach ($profilePath in @($codexPath, $claudePath, $copilotPath)) {
            Assert-Condition (Test-Path -LiteralPath $profilePath -PathType Leaf) "Missing profile $profilePath"
            $profileText = Get-Content -LiteralPath $profilePath -Raw -Encoding utf8
            Assert-Condition ($profileText.Contains($canonicalPath)) "$profilePath does not target $canonicalPath"
            Assert-Condition ($profileText.Contains('Do not spawn another subagent')) "$profilePath permits recursive delegation"
            Assert-Condition ($profileText.Contains('identity firewall')) "$profilePath lacks the identity guard"
        }

        $codexText = Get-Content -LiteralPath $codexPath -Raw -Encoding utf8
        Assert-Condition ($codexText -match "(?m)^name = `"$([regex]::Escape($roleId))`"\r?$") "Codex profile name mismatch for $roleId"

        & git check-ignore -q -- $claudePath
        Assert-Condition ($LASTEXITCODE -ne 0) "Portable Claude role is ignored: $claudePath"
    }

    foreach ($deprecatedRole in @('role-audit-hpo', 'role-audit-perform')) {
        Assert-Condition (-not (Test-Path -LiteralPath ".codex/agents/$deprecatedRole.toml")) "Deprecated Codex profile exists: $deprecatedRole"
        Assert-Condition (-not (Test-Path -LiteralPath ".claude/agents/$deprecatedRole.md")) "Deprecated Claude profile exists: $deprecatedRole"
        Assert-Condition (-not (Test-Path -LiteralPath ".github/agents/$deprecatedRole.agent.md")) "Deprecated Copilot profile exists: $deprecatedRole"
    }

    & git check-ignore -q -- '.claude/settings.json'
    Assert-Condition ($LASTEXITCODE -eq 0) 'Local Claude settings are no longer ignored'
    & git check-ignore -q -- '.claude/skills/.env.example'
    Assert-Condition ($LASTEXITCODE -eq 0) 'Local Claude skill environment example leaks into portable config'

    $pathSensitiveFiles = @(
        '0-agents/mode/audit.md',
        '0-agents/mode/README.md',
        '0-agents/agents/audit-collector.md',
        '0-agents/agents/skills/chrome-devtools/SKILL.md',
        '0-agents/agents/skills/chrome-devtools/scripts/README.md',
        'IDE-SETUP/cursor/.cursor/commands/audit.md',
        'IDE-SETUP/cursor/.cursor/MODES.md'
    )
    foreach ($pathSensitiveFile in $pathSensitiveFiles) {
        $pathText = Get-Content -LiteralPath $pathSensitiveFile -Raw -Encoding utf8
        $prefixes = [regex]::Matches($pathText, '[\w-][\w.-]*[/\\](?:0-agents|shared)\b')
        $unknownPrefixes = @($prefixes | Where-Object { -not (Test-Path -LiteralPath $_.Value -PathType Container) })
        Assert-Condition ($unknownPrefixes.Count -eq 0) "$pathSensitiveFile contains a clone-folder-dependent path: $unknownPrefixes"
    }

    if (-not $SkipCodexDiscovery) {
        $codexCommand = Get-Command codex -ErrorAction SilentlyContinue
        Assert-Condition ($null -ne $codexCommand) 'Codex CLI is not available for discovery validation'

        foreach ($workingPath in @($repoRoot, (Join-Path $repoRoot 'systems'))) {
            Push-Location -LiteralPath $workingPath
            try {
                $promptDump = (& codex debug prompt-input 'Report only which project runtime, skills, and roles apply to a documentation task.' 2>&1 | Out-String)
                Assert-Condition ($LASTEXITCODE -eq 0) "Codex prompt discovery failed from $workingPath"
                Assert-Condition ($promptDump.Contains('PROJECT_RUNTIME_ROUTER_V1')) "Codex did not load AGENTS.md from $workingPath"
                foreach ($skillName in $skillNames) {
                    Assert-Condition ($promptDump.Contains($skillName)) "Codex did not discover $skillName from $workingPath"
                }
            }
            finally {
                Pop-Location
            }
        }
    }
}
finally {
    Pop-Location
}

Write-Output "PASS: $script:AssertionCount runtime-adapter assertions"
