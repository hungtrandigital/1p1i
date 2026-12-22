"""Integration fixtures for both Markdown navigation entry points."""

import os
from pathlib import Path
import runpy
import stat
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch


SCRIPT = Path(__file__).with_name("sync-system-work.py")
SYSTEM_BLOCK = "\n## Work\n\n<!-- system-work:start -->\n<!-- system-work:end -->\n\n## Runbook\n\nKeep this.\n"


class SystemWorkTest(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)

    def write(self, path, source):
        target = self.root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(source.encode("utf-8"))
        return target

    def system(self, slug, identifier, newline="\n"):
        source = f"---\nsystem_id: {identifier}\n---\n\n# {slug}\n{SYSTEM_BLOCK}"
        return self.write(f"systems/{slug}/README.md", source.replace("\n", newline))

    def epic(self, name, entries, *, grouped=False, heading="Send messages"):
        path = f"{name}/README.md" if grouped else f"{name}.md"
        source = "# Account changes\n\n<!-- implementation-work:start -->\n"
        source += "\n".join(entries) + "\n<!-- implementation-work:end -->\n\n"
        return self.write(f"2-offerings/products/{path}", source + f"## {heading}\n\nPlan details.\n")

    def run_sync(self, *args):
        return subprocess.run(
            [sys.executable, str(SCRIPT), "--root", str(self.root), *args],
            capture_output=True,
            encoding="utf-8",
            env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        )

    def test_two_systems_grouped_and_same_named_product_epics(self):
        billing = self.system("billing", "'SYS-001'", "\r\n")
        messages = self.system("messages", '"SYS-002"')
        self.epic("retail/epics/account", [
            "- SYS-001: [Billing plan](#send-messages)",
            "- SYS-002: [Delivery plan](#send-messages)",
        ])
        self.epic("wholesale/epics/account", ["- SYS-001: [Other billing](#send-messages)"], grouped=True)
        self.write("2-offerings/products/retail/epics/README.md", "# Optional folder guide\n")
        self.write("systems/shared/README.md", "# Shared code\n")
        self.write("systems/TEMPLATE-SYSTEM/README.md", "# Starter\n")
        self.write("systems/migration-notes", "A non-system file")
        self.write("2-offerings/products/planned/overview.md", "# Product with no Epics yet\n")

        result = self.run_sync()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("2 systems, 3 work links, 2 updated READMEs", result.stdout)
        self.assertIn(b"retail/epics/account.md#send-messages", billing.read_bytes())
        self.assertIn(b"wholesale/epics/account/README.md#send-messages", billing.read_bytes())
        self.assertNotIn(b"wholesale/", messages.read_bytes())
        self.assertIn(b"retail/epics/account.md#send-messages", messages.read_bytes())
        self.assertIn(b"\r\n## Runbook\r\n\r\nKeep this.\r\n", billing.read_bytes())
        self.assertNotIn(b"\n", billing.read_bytes().replace(b"\r\n", b""))
        self.assertIn("0 updated READMEs", self.run_sync().stdout)
        checked = self.run_sync("--check")
        self.assertEqual(checked.returncode, 0, checked.stderr)

    def test_shared_target_once_and_standalone_work(self):
        readme = self.system("accounts", "SYS-001")
        self.write("systems/accounts/docs/work/identity.md", "# Shared account change\n\n## Publish account\n")
        self.write("systems/accounts/docs/work/health.md", "# Standalone health check\n")
        self.write("systems/accounts/docs/work/README.md", "# Optional section guide\n")
        for product, fragment in (("retail", "#publish-account"), ("wholesale", "")):
            self.epic(f"{product}/epics/account", [
                f"- SYS-001: [Account work](../../../../systems/accounts/docs/work/identity.md{fragment})",
                "- SYS-090: [External work](https://example.invalid/other-repo/plan.md)",
            ])
        result = self.run_sync()
        self.assertEqual(result.returncode, 0, result.stderr)
        text = readme.read_text(encoding="utf-8")
        self.assertEqual(text.count("docs/work/identity.md"), 1)
        self.assertIn("[Shared account change](docs/work/identity.md)", text)
        self.assertIn("retail/epics/account.md", text)
        self.assertIn("wholesale/epics/account.md", text)
        self.assertIn("docs/work/health.md", text)
        self.assertNotIn("Optional section guide", text)
        self.assertNotIn("example.invalid", text)

    def test_grouped_epic_companion_links_and_boundaries(self):
        readme = self.system("billing", "SYS-001")
        epic = self.epic("retail/epics/account", [
            "- SYS-001: [Release plan](plan.md#publish_events)",
            "- SYS-001: [Verification](verification.md)",
        ], grouped=True)
        self.write("2-offerings/products/retail/epics/account/plan.md", "# Plan\n\n## Publish_events\n")
        self.write("2-offerings/products/retail/epics/account/verification.md", "# Verification\n")
        self.epic("retail/epics/other", [], grouped=True)
        self.write("2-offerings/products/retail/epics/other/plan.md", "# Other plan\n\n## Publish_events\n")
        valid = self.run_sync()
        self.assertEqual(valid.returncode, 0, valid.stderr)
        text = readme.read_text(encoding="utf-8")
        self.assertIn("account/plan.md#publish_events", text)
        self.assertIn("account/verification.md", text)
        self.assertIn("account/README.md)", text)
        original = epic.read_text(encoding="utf-8")
        for target, error in (
            ("../other/plan.md#publish_events", "owned by SYS-001"),
            ("plan.md#missing", "missing anchor #missing"),
            ("README.md#send-messages", "companion must be a separate Markdown file"),
        ):
            with self.subTest(target=target):
                epic.write_text(original.replace("plan.md#publish_events", target), encoding="utf-8")
                rejected = self.run_sync()
                self.assertEqual(rejected.returncode, 1)
                self.assertIn(error, rejected.stderr)
                self.assertEqual(readme.read_text(encoding="utf-8"), text)

    def test_check_reports_stale_without_writing(self):
        readme = self.system("billing", "SYS-001")
        before = readme.read_bytes()
        result = self.run_sync("--check")
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn("1 stale READMEs", result.stdout)
        self.assertEqual(readme.read_bytes(), before)

    @unittest.skipUnless(os.name == "posix", "POSIX permissions")
    def test_refresh_preserves_readme_permissions(self):
        readme = self.system("billing", "SYS-001")
        readme.chmod(0o644)
        result = self.run_sync()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(stat.S_IMODE(readme.stat().st_mode), 0o644)

    def test_concurrent_readme_edit_is_preserved(self):
        readme = self.system("billing", "SYS-001")
        newer = readme.read_bytes() + b"\nNew documentation.\n"
        original_read = Path.read_bytes
        reads = 0

        def read_with_edit(path):
            nonlocal reads
            if path == readme:
                reads += 1
                if reads == 2:
                    path.write_bytes(newer)
            return original_read(path)

        refresh = runpy.run_path(str(SCRIPT))["refresh"]
        with patch.object(Path, "read_bytes", read_with_edit):
            with self.assertRaisesRegex(ValueError, "changed during generation"):
                refresh(self.root, False)
        self.assertEqual(readme.read_bytes(), newer)

    def test_write_setup_failure_preserves_original_readme(self):
        readme = self.system("billing", "SYS-001")
        original = readme.read_bytes()
        refresh = runpy.run_path(str(SCRIPT))["refresh"]
        with patch.dict(refresh.__globals__, {"NamedTemporaryFile": self.fail_to_create_tempfile}):
            with self.assertRaisesRegex(PermissionError, "directory is read-only"):
                refresh(self.root, False)
        self.assertEqual(readme.read_bytes(), original)

    def fail_to_create_tempfile(self, **_options):
        raise PermissionError("directory is read-only")

    def test_system_work_record_needs_a_level_one_title(self):
        readme = self.system("billing", "SYS-001")
        original = readme.read_bytes()
        self.write("systems/billing/docs/work/untitled.md", "## A subsection\n")
        result = self.run_sync()
        self.assertEqual(result.returncode, 1)
        self.assertIn("a level-one title is required", result.stderr)
        self.assertEqual(readme.read_bytes(), original)

    def test_duplicate_headings_can_be_linked_by_numbered_anchor(self):
        readme = self.system("billing", "SYS-001")
        epic = self.epic("retail/epics/account", ["- SYS-001: [Plan](#send-messages-1)"])
        with epic.open("a", encoding="utf-8") as stream:
            stream.write("\n## Send messages\n\nSecond set of instructions.\n")
        result = self.run_sync()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("account.md#send-messages-1", readme.read_text(encoding="utf-8"))

    def test_invalid_records_leave_every_readme_unmodified(self):
        billing = self.system("billing", "SYS-001")
        messages = self.system("messages", "SYS-002")
        self.write("systems/messages/docs/work/identity.md", "# Identity\n\n## Send messages\n")
        before = billing.read_bytes(), messages.read_bytes()
        paths = (
            ("SYS-001: [Typo](#missing)", "missing anchor"),
            ("SYS-090: [Wrong system](#send-messages)", "unknown local system"),
            ("SYS-001: [Mismatch](../../../../systems/messages/docs/work/identity.md)", "owned by SYS-001"),
            ("SYS-002: [Typo](../../../../systems/messages/docs/work/identity.md#missing)", "missing anchor"),
            ("SYS-001: [Escape](../../../../../outside.md)", "owned by SYS-001"),
            ("SYS-001: [Unsafe](file:///temp/secret)", "relative local link"),
            ("SYS-001: wrong format", "expected - SYS-###"),
        )
        for record, expected in paths:
            with self.subTest(record=record):
                self.epic("retail/epics/account", ["- " + record])
                result = self.run_sync()
                self.assertEqual(result.returncode, 1)
                self.assertIn(expected, result.stderr)
                self.assertEqual((billing.read_bytes(), messages.read_bytes()), before)

    def test_rejects_malformed_markers_or_duplicate_system_id(self):
        self.system("accounts", "SYS-001")
        self.system("billing", "SYS-001")
        duplicate = self.run_sync()
        self.assertEqual(duplicate.returncode, 1)
        self.assertIn("unique system_id", duplicate.stderr)
        readme = self.system("billing", "SYS-002")
        source = readme.read_text(encoding="utf-8").replace("<!-- system-work:end -->", "")
        readme.write_text(source, encoding="utf-8")
        malformed = self.run_sync()
        self.assertEqual(malformed.returncode, 1)
        self.assertIn("ordered system-work marker pair", malformed.stderr)

    def test_recognizes_explicit_anchors_but_ignores_fenced_examples(self):
        readme = self.system("accounts", "SYS-001")
        epic = self.epic("retail/epics/account", ["- SYS-001: [Plan](#work-042)"])
        with epic.open("a", encoding="utf-8") as stream:
            stream.write('\n<a name="work-042"></a>\n\n```markdown\n## Fake\n<!-- implementation-work:end -->\n```\n')
        result = self.run_sync()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn("#work-042", readme.read_text(encoding="utf-8"))
        text = epic.read_text(encoding="utf-8").replace("](#work-042)", "](#fake)")
        epic.write_text(text, encoding="utf-8")
        result = self.run_sync()
        self.assertEqual(result.returncode, 1)
        self.assertIn("missing anchor #fake", result.stderr)

    def test_formatted_headings_require_an_explicit_anchor(self):
        readme = self.system("accounts", "SYS-001")
        entry = "- SYS-001: [Plan](#publish-eventsrunbookmd)"
        heading = "[Publish events](runbook.md)"
        epic = self.epic("retail/epics/account", [entry], heading=heading)
        invalid = self.run_sync()
        self.assertEqual(invalid.returncode, 1)
        self.assertIn("missing anchor #publish-eventsrunbookmd", invalid.stderr)
        source = epic.read_text(encoding="utf-8")
        epic.write_text(source.replace(heading, "_Publish_").replace("publish-eventsrunbookmd", "_publish_"), encoding="utf-8")
        invalid = self.run_sync()
        self.assertEqual(invalid.returncode, 1)
        self.assertIn("missing anchor #_publish_", invalid.stderr)
        source = source.replace(entry, "- SYS-001: [Plan](#publish-events)")
        epic.write_text(source.replace(f"## {heading}", f'<a name="publish-events"></a>\n\n## {heading}'), encoding="utf-8")
        self.epic("wholesale/epics/account", ["- SYS-001: [Plan](#gửi-thông-báo)"], heading="Gửi thông báo")
        valid = self.run_sync()
        self.assertEqual(valid.returncode, 0, valid.stderr)
        text = readme.read_text(encoding="utf-8")
        self.assertIn("retail/epics/account.md#publish-events", text)
        self.assertIn("wholesale/epics/account.md#g%E1%BB%ADi-th%C3%B4ng-b%C3%A1o", text)

    def test_will_not_follow_linked_system_directory(self):
        target = self.write("external/README.md", "outside system scope")
        system = self.root / "systems" / "billing"
        system.parent.mkdir()
        if os.name == "nt":
            junction = subprocess.run(
                ["cmd", "/d", "/c", "mklink", "/j", str(system), str(target.parent)],
                capture_output=True, text=True,
            )
            self.assertEqual(junction.returncode, 0, junction.stderr)
        else:
            system.symlink_to(target.parent, target_is_directory=True)
        result = self.run_sync()
        self.assertEqual(result.returncode, 1)
        self.assertIn("reparse points", result.stderr)
        self.assertEqual(target.read_text(encoding="utf-8"), "outside system scope")


if __name__ == "__main__":
    unittest.main()
