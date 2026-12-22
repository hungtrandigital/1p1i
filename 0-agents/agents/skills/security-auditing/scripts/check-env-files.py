#!/usr/bin/env python3
"""
Environment Files Security Checker

Verifies .env files are properly configured:
- .env is in .gitignore
- .env.example exists
- .env.example has no real secrets
"""

import argparse
import re
import sys
from pathlib import Path
from typing import List, Dict

# Patterns that indicate real secrets (not placeholders)
REAL_SECRET_PATTERNS = [
    r'sk-[a-zA-Z0-9_\-]{32,}',  # OpenAI/Stripe keys
    r'pk_[a-zA-Z0-9_\-]{32,}',  # Stripe publishable keys
    r'ghp_[a-zA-Z0-9_\-]{36}',  # GitHub tokens
    r'AKIA[0-9A-Z]{16}',  # AWS keys
    r'[a-zA-Z0-9_\-+/=]{40,}',  # Long base64-like strings
]

# Placeholder patterns (OK in .env.example)
PLACEHOLDER_PATTERNS = [
    r'your-.*-here',
    r'<.*>',
    r'\[.*\]',
    r'CHANGE_ME',
    r'REPLACE_ME',
    r'example',
    r'placeholder',
    r'xxx',
    r'\.\.\.',
]


def check_gitignore(project_root: Path) -> Dict:
    """Check if .env is in .gitignore."""
    gitignore_path = project_root / '.gitignore'
    
    result = {
        'status': 'unknown',
        'message': '',
        'file': str(gitignore_path)
    }
    
    if not gitignore_path.exists():
        result['status'] = 'missing'
        result['message'] = '.gitignore file not found'
        return result
    
    with open(gitignore_path, 'r') as f:
        content = f.read()
        
    # Check for .env patterns
    env_patterns = ['.env', '.env.local', '.env.*.local']
    found_patterns = []
    
    for pattern in env_patterns:
        if pattern in content:
            found_patterns.append(pattern)
    
    if found_patterns:
        result['status'] = 'ok'
        result['message'] = f'.env patterns found in .gitignore: {", ".join(found_patterns)}'
    else:
        result['status'] = 'warning'
        result['message'] = '.env not found in .gitignore'
    
    return result


def check_env_example(project_root: Path) -> Dict:
    """Check if .env.example exists and has no real secrets."""
    env_example_path = project_root / '.env.example'
    
    result = {
        'status': 'unknown',
        'message': '',
        'file': str(env_example_path),
        'issues': []
    }
    
    if not env_example_path.exists():
        result['status'] = 'missing'
        result['message'] = '.env.example file not found'
        return result
    
    result['status'] = 'ok'
    
    # Check for real secrets
    with open(env_example_path, 'r') as f:
        for line_num, line in enumerate(f, 1):
            # Skip comments
            if line.strip().startswith('#'):
                continue
            
            # Check for real secrets
            for pattern in REAL_SECRET_PATTERNS:
                if re.search(pattern, line, re.IGNORECASE):
                    # Check if it's a placeholder
                    is_placeholder = any(
                        re.search(placeholder, line, re.IGNORECASE)
                        for placeholder in PLACEHOLDER_PATTERNS
                    )
                    
                    if not is_placeholder:
                        result['status'] = 'error'
                        result['issues'].append({
                            'line': line_num,
                            'issue': f'Potential real secret found: {line.strip()[:50]}'
                        })
    
    if result['status'] == 'ok':
        result['message'] = '.env.example looks safe (no real secrets detected)'
    
    return result


def check_env_committed(project_root: Path) -> Dict:
    """Check if .env file is committed to git."""
    env_path = project_root / '.env'
    
    result = {
        'status': 'unknown',
        'message': '',
        'file': str(env_path)
    }
    
    if not env_path.exists():
        result['status'] = 'ok'
        result['message'] = '.env file does not exist (OK)'
        return result
    
    # Check if .env is tracked by git
    import subprocess
    
    try:
        result_git = subprocess.run(
            ['git', 'ls-files', '--error-unmatch', '.env'],
            cwd=project_root,
            capture_output=True,
            text=True
        )
        
        if result_git.returncode == 0:
            result['status'] = 'error'
            result['message'] = '.env file is tracked by git (CRITICAL: Remove immediately!)'
        else:
            result['status'] = 'ok'
            result['message'] = '.env file exists but is not tracked by git (OK)'
    except FileNotFoundError:
        result['status'] = 'warning'
        result['message'] = 'Git not found, cannot check if .env is committed'
    except Exception as e:
        result['status'] = 'warning'
        result['message'] = f'Error checking git: {e}'
    
    return result


def main():
    parser = argparse.ArgumentParser(
        description='Check environment files security configuration',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Check current directory
  python check-env-files.py

  # Check specific directory
  python check-env-files.py --path systems/example-system
        """
    )
    
    parser.add_argument(
        '--path',
        type=str,
        default='.',
        help='Path to check (default: current directory)'
    )
    
    parser.add_argument(
        '--format',
        choices=['text', 'json'],
        default='text',
        help='Output format (default: text)'
    )
    
    args = parser.parse_args()
    
    project_root = Path(args.path)
    if not project_root.exists():
        print(f"Error: Path {project_root} does not exist", file=sys.stderr)
        sys.exit(1)
    
    # Run checks
    checks = {
        'gitignore': check_gitignore(project_root),
        'env_example': check_env_example(project_root),
        'env_committed': check_env_committed(project_root),
    }
    
    # Output results
    if args.format == 'json':
        import json
        output = {
            'checks': checks,
            'overall_status': 'ok' if all(
                c['status'] in ('ok', 'unknown') for c in checks.values()
            ) else 'error'
        }
        print(json.dumps(output, indent=2))
    else:
        print("Environment Files Security Check\n")
        print("=" * 50)
        
        for check_name, check_result in checks.items():
            status_icon = {
                'ok': '✅',
                'error': '❌',
                'warning': '⚠️',
                'missing': '⚠️',
                'unknown': '❓'
            }.get(check_result['status'], '❓')
            
            print(f"\n{status_icon} {check_name.replace('_', ' ').title()}")
            print(f"   {check_result['message']}")
            
            if check_result.get('issues'):
                for issue in check_result['issues']:
                    print(f"   - Line {issue['line']}: {issue['issue']}")
        
        # Overall status
        has_errors = any(c['status'] == 'error' for c in checks.values())
        if has_errors:
            print("\n❌ Security issues found!")
            sys.exit(1)
        else:
            print("\n✅ All checks passed!")
            sys.exit(0)


if __name__ == '__main__':
    main()

