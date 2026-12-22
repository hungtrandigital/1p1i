#!/usr/bin/env python3
"""
Dependency Vulnerability Auditor

Audits dependencies for known vulnerabilities using npm audit, pip-audit, etc.
"""

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Dict, List, Optional


def run_npm_audit(project_path: Path) -> Optional[Dict]:
    """Run npm audit and parse results."""
    package_json = project_path / 'package.json'
    if not package_json.exists():
        return None
    
    try:
        result = subprocess.run(
            ['npm', 'audit', '--json'],
            cwd=project_path,
            capture_output=True,
            text=True,
            timeout=300
        )
        
        if result.returncode != 0 and result.stdout:
            audit_data = json.loads(result.stdout)
            return {
                'type': 'npm',
                'vulnerabilities': audit_data.get('vulnerabilities', {}),
                'metadata': audit_data.get('metadata', {}),
                'advisories': audit_data.get('advisories', {}),
            }
    except FileNotFoundError:
        return {'error': 'npm not found'}
    except json.JSONDecodeError:
        return {'error': 'Failed to parse npm audit output'}
    except subprocess.TimeoutExpired:
        return {'error': 'npm audit timed out'}
    except Exception as e:
        return {'error': str(e)}
    
    return None


def run_pip_audit(project_path: Path) -> Optional[Dict]:
    """Run pip-audit and parse results."""
    requirements_files = [
        project_path / 'requirements.txt',
        project_path / 'requirements-dev.txt',
        project_path / 'Pipfile',
    ]
    
    if not any(f.exists() for f in requirements_files):
        return None
    
    try:
        result = subprocess.run(
            ['pip-audit', '--format', 'json'],
            cwd=project_path,
            capture_output=True,
            text=True,
            timeout=300
        )
        
        if result.stdout:
            audit_data = json.loads(result.stdout)
            return {
                'type': 'pip',
                'vulnerabilities': audit_data.get('vulnerabilities', []),
            }
    except FileNotFoundError:
        return {'error': 'pip-audit not found. Install with: pip install pip-audit'}
    except json.JSONDecodeError:
        return {'error': 'Failed to parse pip-audit output'}
    except subprocess.TimeoutExpired:
        return {'error': 'pip-audit timed out'}
    except Exception as e:
        return {'error': str(e)}
    
    return None


def count_vulnerabilities_by_severity(audit_result: Dict) -> Dict[str, int]:
    """Count vulnerabilities by severity."""
    counts = {'critical': 0, 'high': 0, 'medium': 0, 'low': 0, 'info': 0}
    
    if audit_result.get('type') == 'npm':
        vulnerabilities = audit_result.get('vulnerabilities', {})
        for vuln in vulnerabilities.values():
            severity = vuln.get('severity', 'info').lower()
            if severity in counts:
                counts[severity] += 1
    
    elif audit_result.get('type') == 'pip':
        vulnerabilities = audit_result.get('vulnerabilities', [])
        for vuln in vulnerabilities:
            severity = vuln.get('severity', 'info').lower()
            if severity in counts:
                counts[severity] += 1
    
    return counts


def format_output(audit_results: List[Dict], format_type: str = 'text') -> str:
    """Format audit results for output."""
    if format_type == 'json':
        return json.dumps(audit_results, indent=2)
    
    output = []
    output.append("Dependency Vulnerability Audit\n")
    output.append("=" * 50)
    
    for result in audit_results:
        if 'error' in result:
            output.append(f"\n❌ {result['type']}: {result['error']}")
            continue
        
        if result.get('type') == 'npm':
            counts = count_vulnerabilities_by_severity(result)
            total = sum(counts.values())
            
            if total == 0:
                output.append(f"\n✅ npm: No vulnerabilities found")
            else:
                output.append(f"\n⚠️  npm: {total} vulnerability(ies) found")
                for severity, count in counts.items():
                    if count > 0:
                        output.append(f"   {severity.capitalize()}: {count}")
        
        elif result.get('type') == 'pip':
            vulnerabilities = result.get('vulnerabilities', [])
            total = len(vulnerabilities)
            
            if total == 0:
                output.append(f"\n✅ pip: No vulnerabilities found")
            else:
                output.append(f"\n⚠️  pip: {total} vulnerability(ies) found")
                for vuln in vulnerabilities[:10]:  # Show first 10
                    output.append(f"   - {vuln.get('name', 'unknown')}: {vuln.get('id', 'unknown')}")
                if total > 10:
                    output.append(f"   ... and {total - 10} more")
    
    return '\n'.join(output)


def main():
    parser = argparse.ArgumentParser(
        description='Audit dependencies for vulnerabilities',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Examples:
  # Audit current directory
  python audit-dependencies.py

  # Audit specific directory
  python audit-dependencies.py --path systems/example-system

  # Output JSON
  python audit-dependencies.py --format json

  # Fail on high/critical vulnerabilities
  python audit-dependencies.py --fail-on-high
        """
    )
    
    parser.add_argument(
        '--path',
        type=str,
        default='.',
        help='Path to audit (default: current directory)'
    )
    
    parser.add_argument(
        '--format',
        choices=['text', 'json'],
        default='text',
        help='Output format (default: text)'
    )
    
    parser.add_argument(
        '--fail-on-high',
        action='store_true',
        help='Exit with error code if high/critical vulnerabilities found'
    )
    
    args = parser.parse_args()
    
    project_path = Path(args.path)
    if not project_path.exists():
        print(f"Error: Path {project_path} does not exist", file=sys.stderr)
        sys.exit(1)
    
    # Run audits
    audit_results = []
    
    npm_result = run_npm_audit(project_path)
    if npm_result:
        audit_results.append(npm_result)
    
    pip_result = run_pip_audit(project_path)
    if pip_result:
        audit_results.append(pip_result)
    
    if not audit_results:
        print("No dependency files found (package.json, requirements.txt, etc.)", file=sys.stderr)
        sys.exit(0)
    
    # Output results
    output = format_output(audit_results, args.format)
    print(output)
    
    # Check for high/critical vulnerabilities
    if args.fail_on_high:
        for result in audit_results:
            if 'error' in result:
                continue
            
            counts = count_vulnerabilities_by_severity(result)
            if counts['critical'] > 0 or counts['high'] > 0:
                print("\n❌ High or critical vulnerabilities found!", file=sys.stderr)
                sys.exit(1)
    
    sys.exit(0)


if __name__ == '__main__':
    main()

