#!/usr/bin/env python3
"""
Secrets Detection Scanner

Scans codebase for exposed API keys, passwords, tokens, and other secrets.
Supports multiple file types and patterns.
"""

import argparse
import re
import sys
from pathlib import Path
from typing import List, Dict, Tuple

# Common secret patterns
SECRET_PATTERNS = [
    # API Keys
    (r'API[_-]?KEY\s*[=:]\s*["\']?([a-zA-Z0-9_\-]{20,})["\']?', 'API Key'),
    (r'sk-[a-zA-Z0-9_\-]{32,}', 'OpenAI/Stripe API Key'),
    (r'pk_[a-zA-Z0-9_\-]{32,}', 'Stripe Publishable Key'),
    (r'ghp_[a-zA-Z0-9_\-]{36}', 'GitHub Personal Access Token'),
    (r'gho_[a-zA-Z0-9_\-]{36}', 'GitHub OAuth Token'),
    (r'xox[baprs]-[a-zA-Z0-9_\-]{10,}', 'Slack Token'),
    (r'AKIA[0-9A-Z]{16}', 'AWS Access Key ID'),
    (r'AIza[0-9A-Za-z_\-]{35}', 'Google API Key'),
    
    # Passwords
    (r'PASSWORD\s*[=:]\s*["\']?([^"\'\s]{8,})["\']?', 'Password'),
    (r'PASSWD\s*[=:]\s*["\']?([^"\'\s]{8,})["\']?', 'Password'),
    (r'password\s*[=:]\s*["\']?([^"\'\s]{8,})["\']?', 'Password'),
    
    # Tokens
    (r'TOKEN\s*[=:]\s*["\']?([a-zA-Z0-9_\-]{20,})["\']?', 'Token'),
    (r'SECRET\s*[=:]\s*["\']?([a-zA-Z0-9_\-]{20,})["\']?', 'Secret'),
    (r'JWT[_-]?SECRET\s*[=:]\s*["\']?([a-zA-Z0-9_\-]{20,})["\']?', 'JWT Secret'),
    (r'NEXTAUTH[_-]?SECRET\s*[=:]\s*["\']?([a-zA-Z0-9_\-]{20,})["\']?', 'NextAuth Secret'),
    
    # Database URLs with credentials
    (r'(?:postgres|mysql|mongodb)://[^:]+:[^@]+@', 'Database URL with credentials'),
    (r'DATABASE[_-]?URL\s*[=:]\s*["\']?[^"\']*://[^:]+:[^@]+@', 'Database URL'),
    
    # Cloud credentials
    (r'AWS[_-]?SECRET[_-]?ACCESS[_-]?KEY\s*[=:]\s*["\']?([a-zA-Z0-9_\-+/=]{20,})["\']?', 'AWS Secret Key'),
    (r'AZURE[_-]?KEY\s*[=:]\s*["\']?([a-zA-Z0-9_\-+/=]{20,})["\']?', 'Azure Key'),
    (r'GCP[_-]?KEY\s*[=:]\s*["\']?([a-zA-Z0-9_\-+/=]{20,})["\']?', 'GCP Key'),
]

# File extensions to scan
SCAN_EXTENSIONS = {
    '.ts', '.tsx', '.js', '.jsx', '.py', '.java', '.go', '.rs',
    '.md', '.txt', '.rst', '.json', '.yaml', '.yml', '.env',
    '.sh', '.bash', '.zsh', '.ps1', '.bat'
}

# Directories to exclude
EXCLUDE_DIRS = {
    'node_modules', '.next', '.git', 'dist', 'build', '__pycache__',
    '.venv', 'venv', 'env', '.env', 'coverage', '.nyc_output'
}

# Files to exclude
EXCLUDE_FILES = {
    'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml',  # Lock files are OK
    '.secrets.baseline',  # Baseline files
}


def should_scan_file(file_path: Path, exclude_patterns: List[str]) -> bool:
    """Check if file should be scanned."""
    # Check extension
    if file_path.suffix not in SCAN_EXTENSIONS:
        return False
    
    # Check exclude patterns
    for pattern in exclude_patterns:
        if pattern in str(file_path):
            return False
    
    # Check exclude directories
    for part in file_path.parts:
        if part in EXCLUDE_DIRS:
            return False
    
    # Check exclude files
    if file_path.name in EXCLUDE_FILES:
        return False
    
    return True


def scan_file(file_path: Path, patterns: List[Tuple[str, str]]) -> List[Dict]:
    """Scan a single file for secrets."""
    findings = []
    
    try:
        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
            for line_num, line in enumerate(f, 1):
                for pattern, secret_type in patterns:
                    matches = re.finditer(pattern, line, re.IGNORECASE)
                    for match in matches:
                        # Extract the secret value (group 1 if available, else full match)
                        secret_value = match.group(1) if match.lastindex else match.group(0)
                        
                        # Mask the secret for display
                        if len(secret_value) > 8:
                            masked = secret_value[:4] + '*' * (len(secret_value) - 8) + secret_value[-4:]
                        else:
                            masked = '*' * len(secret_value)
                        
                        findings.append({
                            'file': str(file_path),
                            'line': line_num,
                            'type': secret_type,
                            'value': masked,
                            'full_match': match.group(0),
                            'line_content': line.strip()[:100]  # First 100 chars
                        })
    except Exception as e:
        print(f"Warning: Error scanning {file_path}: {e}", file=sys.stderr)
    
    return findings


def scan_directory(
    directory: Path,
    patterns: List[Tuple[str, str]],
    exclude_patterns: List[str]
) -> List[Dict]:
    """Scan a directory recursively for secrets."""
    findings = []
    
    for file_path in directory.rglob('*'):
        if file_path.is_file() and should_scan_file(file_path, exclude_patterns):
            file_findings = scan_file(file_path, patterns)
            findings.extend(file_findings)
    
    return findings


def main():
    parser = argparse.ArgumentParser(
        description='Scan codebase for exposed secrets',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Scan current directory
  python scan-secrets.py

  # Scan specific directory
  python scan-secrets.py --path systems/

  # Exclude patterns
  python scan-secrets.py --exclude node_modules --exclude .next

  # Fail on secrets found
  python scan-secrets.py --fail-on-secrets

  # Output JSON
  python scan-secrets.py --format json
        """
    )
    
    parser.add_argument(
        '--path',
        type=str,
        default='.',
        help='Path to scan (default: current directory)'
    )
    
    parser.add_argument(
        '--exclude',
        action='append',
        default=[],
        help='Exclude pattern (can be used multiple times)'
    )
    
    parser.add_argument(
        '--fail-on-secrets',
        action='store_true',
        help='Exit with error code if secrets found'
    )
    
    parser.add_argument(
        '--format',
        choices=['text', 'json'],
        default='text',
        help='Output format (default: text)'
    )
    
    args = parser.parse_args()
    
    scan_path = Path(args.path)
    if not scan_path.exists():
        print(f"Error: Path {scan_path} does not exist", file=sys.stderr)
        sys.exit(1)
    
    # Add default excludes
    exclude_patterns = args.exclude + list(EXCLUDE_DIRS)
    
    # Scan for secrets
    findings = []
    if scan_path.is_file():
        if should_scan_file(scan_path, exclude_patterns):
            findings = scan_file(scan_path, SECRET_PATTERNS)
    else:
        findings = scan_directory(scan_path, SECRET_PATTERNS, exclude_patterns)
    
    # Output results
    if args.format == 'json':
        import json
        output = {
            'total_findings': len(findings),
            'findings': findings
        }
        print(json.dumps(output, indent=2))
    else:
        if findings:
            print(f"❌ Found {len(findings)} potential secret(s):\n")
            for finding in findings:
                print(f"File: {finding['file']}")
                print(f"Line: {finding['line']}")
                print(f"Type: {finding['type']}")
                print(f"Value: {finding['value']}")
                print(f"Match: {finding['line_content']}")
                print()
        else:
            print("✅ No secrets detected")
    
    # Exit with error if secrets found and --fail-on-secrets
    if findings and args.fail_on_secrets:
        sys.exit(1)
    
    sys.exit(0)


if __name__ == '__main__':
    main()

