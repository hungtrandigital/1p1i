# Secrets Detection

Detecting exposed API keys, passwords, tokens, and other secrets in code, documentation, and git history.

## Why Secrets Detection is Critical

**Impact of Exposed Secrets:**
- 83% of data breaches involve exposed credentials (Verizon DBIR 2024)
- Average cost of data breach: $4.45M (IBM 2023)
- Exposed API keys can lead to unauthorized access, data theft, and service abuse

## What to Scan For

### Common Secret Patterns

**API Keys:**
- `API_KEY`, `api_key`, `apiKey`
- `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`
- `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`
- `GITHUB_TOKEN`, `GITLAB_TOKEN`
- Pattern: `sk-`, `pk_`, `ghp_`, `AKIA`

**Passwords:**
- `PASSWORD`, `password`, `passwd`
- `DB_PASSWORD`, `DATABASE_PASSWORD`
- `ADMIN_PASSWORD`
- Pattern: `password=`, `passwd=`

**Tokens:**
- `TOKEN`, `token`, `access_token`
- `JWT_SECRET`, `SESSION_SECRET`
- `NEXTAUTH_SECRET`
- Pattern: `Bearer `, `token=`

**Database Credentials:**
- `DATABASE_URL`, `DB_URL`
- `MONGODB_URI`, `POSTGRES_URL`
- Pattern: `://user:pass@`, `mongodb://`, `postgresql://`

**Cloud Credentials:**
- `AWS_SECRET`, `AZURE_KEY`, `GCP_KEY`
- `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`
- Pattern: `sk_live_`, `pk_live_`

## Where Secrets Get Exposed

### 1. Source Code Files
```typescript
// BAD: Hardcoded API key
const apiKey = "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";

// GOOD: From environment variable
const apiKey = process.env.OPENAI_API_KEY;
if (!apiKey) throw new Error('OPENAI_API_KEY not set');
```

### 2. Documentation Files
```markdown
# BAD: Exposed in README
export PLATFORM_OPENAI_API_KEY="sk-proj-xa_esXyD8Tz8..."

# GOOD: Placeholder in .env.example
PLATFORM_OPENAI_API_KEY=your-api-key-here
```

### 3. Configuration Files
```json
// BAD: In config.json
{
  "apiKey": "sk-proj-xa_esXyD8Tz8..."
}

// GOOD: Reference to environment
{
  "apiKey": "${OPENAI_API_KEY}"
}
```

### 4. Git History
```bash
# Check git history for exposed secrets
git log -p -S "API_KEY" --all
git log -p -S "sk-" --all
git log -p --all | grep -i "password\|secret\|token"
```

### 5. Environment Files
```bash
# BAD: .env committed to git
# .env file should be in .gitignore

# GOOD: .env.example with placeholders
# .env.example can be committed (no real secrets)
```

## Detection Methods

### 1. Automated Scanning

**Using scan-secrets.py:**
```bash
python 0-agents/agents/skills/security-auditing/scripts/scan-secrets.py \
  --path systems/ \
  --exclude node_modules \
  --exclude .next \
  --exclude .git
```

**Using truffleHog:**
```bash
trufflehog git file://. --json
```

**Using git-secrets:**
```bash
git secrets --scan
git secrets --scan-history
```

**Using detect-secrets:**
```bash
detect-secrets scan --baseline .secrets.baseline
detect-secrets audit .secrets.baseline
```

### 2. Manual Review Checklist

- [ ] Scan all `.ts`, `.tsx`, `.js`, `.jsx`, `.py` files
- [ ] Check all `.md`, `.txt`, `.rst` documentation files
- [ ] Review `.json`, `.yaml`, `.yml` configuration files
- [ ] Check `.env` files (should be gitignored)
- [ ] Verify `.env.example` has no real secrets
- [ ] Scan git history for previously committed secrets
- [ ] Check commit messages for exposed secrets
- [ ] Review PR descriptions and comments

### 3. Pre-commit Hooks

```bash
#!/bin/sh
# .git/hooks/pre-commit

# Run secrets detection
python scripts/scan-secrets.py --path . --fail-on-secrets

if [ $? -ne 0 ]; then
  echo "❌ Secrets detected! Commit blocked."
  exit 1
fi
```

## Remediation Steps

### 1. If Secrets Found in Code

**Immediate Actions:**
1. **Rotate the exposed secret immediately**
2. Remove secret from code
3. Replace with environment variable reference
4. Update `.env.example` with placeholder
5. Commit the fix
6. Scan git history and remove from history if needed

**Remove from Git History:**
```bash
# Use git filter-branch or BFG Repo-Cleaner
git filter-branch --force --index-filter \
  "git rm --cached --ignore-unmatch path/to/file" \
  --prune-empty --tag-name-filter cat -- --all

# Or use BFG (faster)
bfg --replace-text passwords.txt
git reflog expire --expire=now --all
git gc --prune=now --aggressive
```

### 2. If Secrets Found in Documentation

1. Remove secret from documentation
2. Replace with placeholder or reference to `.env.example`
3. Add warning about not committing real secrets
4. Rotate the exposed secret

### 3. Prevention

**Best Practices:**
- ✅ Always use environment variables for secrets
- ✅ Never commit `.env` files (ensure in `.gitignore`)
- ✅ Use `.env.example` with placeholders
- ✅ Set up pre-commit hooks for secrets detection
- ✅ Run secrets scanning in CI/CD
- ✅ Regular git history scans
- ✅ Use secret management tools (Vault, AWS Secrets Manager)

## Tools Comparison

| Tool | Language | Speed | Accuracy | Git History |
|------|----------|-------|-----------|-------------|
| truffleHog | Python | Fast | High | ✅ |
| git-secrets | Shell | Fast | Medium | ✅ |
| detect-secrets | Python | Medium | High | ❌ |
| scan-secrets.py | Python | Fast | High | ✅ |
| Semgrep | Multi | Fast | High | ❌ |

## Integration with CI/CD

**GitHub Actions:**
```yaml
- name: Scan for secrets
  uses: trufflesecurity/trufflehog@main
  with:
    path: ./
    base: ${{ github.event.repository.default_branch }}
    head: HEAD
```

**GitLab CI:**
```yaml
secrets_detection:
  stage: test
  script:
    - pip install truffleHog
    - trufflehog git file://. --json
```

## Success Metrics

- ✅ Zero secrets in codebase
- ✅ Zero secrets in documentation
- ✅ Zero secrets in git history (after cleanup)
- ✅ Pre-commit hooks prevent secret commits
- ✅ CI/CD blocks PRs with secrets
- ✅ Regular automated scans running

## Resources

- TruffleHog: https://github.com/trufflesecurity/trufflehog
- git-secrets: https://github.com/awslabs/git-secrets
- detect-secrets: https://github.com/Yelp/detect-secrets
- OWASP Secrets Management: https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html

