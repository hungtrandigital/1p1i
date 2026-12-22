---
name: security-auditing
description: Use when performing security audits, scanning for exposed secrets, checking dependency vulnerabilities, verifying OWASP Top 10 compliance, testing authentication/authorization, validating input sanitization, reviewing security headers, auditing API security, checking compliance requirements, or ensuring secure coding practices. Essential for pre-commit security checks, CI/CD security scanning, code review security verification, and regular security audits.
license: MIT
version: 1.0.0
---

# Security Auditing Skill

Production-ready security auditing with automated scanning, vulnerability detection, and compliance verification.

## When to Use

- Performing security audits on code changes
- Scanning for exposed secrets (API keys, passwords, tokens)
- Checking dependency vulnerabilities (npm audit, pip-audit)
- Verifying OWASP Top 10 compliance
- Testing authentication and authorization
- Validating input sanitization and injection prevention
- Reviewing security headers and configurations
- Auditing API security
- Checking compliance requirements
- Pre-commit security checks
- CI/CD security scanning

## Reference Navigation

**Core Security Practices:**
- `secrets-detection.md` - Detecting exposed API keys, passwords, tokens in code and documentation
- `vulnerability-scanning.md` - Dependency vulnerability scanning, CVE checks, supply chain security
- `api-security.md` - API security patterns, authentication, authorization, rate limiting
- `compliance-checklist.md` - OWASP Top 10 checklist, security headers, compliance verification

**Enhanced from Backend Security:**
- See `../backend-development/references/backend-security.md` for comprehensive security best practices
- See `../backend-development/references/backend-authentication.md` for authentication patterns

## Key Security Practices (2025)

**Secrets Management:** Environment variables only, never in code/docs, `.env` gitignored, `.env.example` without real secrets

**Vulnerability Scanning:** npm audit, pip-audit, Snyk, Dependabot, regular dependency updates

**OWASP Top 10 (2025):** Broken Access Control, Cryptographic Failures, Injection Attacks, Insecure Design, Security Misconfiguration, Vulnerable Components, Authentication Failures, Software & Data Integrity Failures, Logging & Monitoring Failures, SSRF

**Security Testing:** Authentication tests, authorization tests, input validation tests, security test coverage ≥80%

## Quick Decision Matrix

| Security Concern | Tool/Check |
|------------------|------------|
| Exposed API keys | `scan-secrets.py`, `truffleHog`, `git-secrets` |
| Dependency vulnerabilities | `npm audit`, `pip-audit`, `snyk` |
| SQL injection | Parameterized queries, input validation |
| XSS attacks | Output encoding, CSP headers |
| Broken authentication | OAuth 2.1, JWT, MFA, rate limiting |
| Security headers | HSTS, CSP, X-Frame-Options, X-Content-Type-Options |
| Secrets in git history | `git log -p -S "API_KEY" --all` |

## Implementation Checklist

**Secrets Detection:**
1. Run `scan-secrets.py` on codebase
2. Check git history for exposed secrets
3. Verify `.env` files are gitignored
4. Check documentation for exposed secrets
5. Verify `.env.example` has no real secrets

**Dependency Scanning:**
1. Run `npm audit` or `pip-audit`
2. Check for known CVEs
3. Update vulnerable dependencies
4. Verify lock files committed
5. Set up Dependabot/Renovate

**Security Testing:**
1. Write authentication tests
2. Write authorization tests
3. Write input validation tests
4. Achieve ≥80% security test coverage
5. Run security tests in CI/CD

**OWASP Top 10 Compliance:**
1. Verify access control (RBAC)
2. Check cryptographic practices (Argon2id, TLS 1.3)
3. Verify injection prevention (parameterized queries)
4. Review security design
5. Check security configuration
6. Audit dependencies
7. Verify authentication
8. Check data integrity
9. Verify logging/monitoring
10. Check SSRF prevention

## Security Scanning Scripts

**Available Scripts:**
- `scan-secrets.py` - Scan codebase for exposed secrets
- `check-env-files.py` - Verify .env files are properly configured
- `audit-dependencies.py` - Audit dependencies for vulnerabilities
- `security-test.js` - Security test suite

**Usage:**
```bash
# Scan for secrets
python scripts/scan-secrets.py --path systems/

# Check .env files
python scripts/check-env-files.py

# Audit dependencies
python scripts/audit-dependencies.py

# Run security tests
node scripts/security-test.js
```

## Resources

- OWASP Top 10: https://owasp.org/www-project-top-ten/
- OWASP Cheat Sheets: https://cheatsheetseries.owasp.org/
- CWE Top 25: https://cwe.mitre.org/top25/
- NIST Guidelines: https://www.nist.gov/cybersecurity
- Snyk: https://snyk.io/
- Semgrep: https://semgrep.dev/

