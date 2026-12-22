"""Refresh system README work links from canonical Markdown records."""

import argparse
from collections import defaultdict
import os
from pathlib import Path
import re
import stat
import sys
from tempfile import NamedTemporaryFile
from urllib.parse import quote, unquote, urlsplit


SLUG = r"[a-z0-9]+(?:-[a-z0-9]+)*"
SYSTEM_ID = r"SYS-[0-9]{3,}"
WORK_LINK = re.compile(rf"- ({SYSTEM_ID}): \[([^\]]+)\]\(([^\s()]+)\)")
EMPTY = "No work records yet."


def guard(root, path):
    """Reject links and junctions before traversing or replacing any path."""
    current = root
    for part in path.relative_to(root).parts:
        current /= part
        try:
            info = current.lstat()
        except FileNotFoundError:
            break
        if stat.S_ISLNK(info.st_mode) or (
            getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
        ):
            raise ValueError(f"{current}: symbolic links and reparse points are unsupported")
    return path


def document_lines(source):
    """Yield line numbers and Markdown outside fenced code blocks."""
    fence = ""
    for number, line in enumerate(source.splitlines()):
        match = re.match(r"^ {0,3}(`{3,}|~{3,})(.*)$", line)
        if not fence and match:
            fence = match[1]
        elif fence:
            if match and match[1].startswith(fence) and not match[2].strip():
                fence = ""
        else:
            yield number, line


def block(path, source, name):
    start = f"<!-- {name}:start -->"
    end = f"<!-- {name}:end -->"
    markers = [(index, line) for index, line in document_lines(source) if line in (start, end)]
    if [line for _, line in markers] != [start, end]:
        raise ValueError(f"{path}: expected one ordered {name} marker pair")
    return markers[0][0] + 1, markers[1][0]


def title(path, source):
    for _, line in document_lines(source):
        if line.startswith("# ") and line[2:].strip():
            return line[2:].strip()
    raise ValueError(f"{path}: a level-one title is required")


def anchors(source):
    headings, custom = set(), set()
    for _, line in document_lines(source):
        heading = re.fullmatch(r" {0,3}#{1,6}[ \t]+(.+)", line)
        explicit = re.fullmatch(r'<a (?:id|name)="([^"]+)"></a>', line.strip())
        if heading:
            plain = re.sub(r"[ \t]+#+$", "", heading[1].strip())
            if not re.fullmatch(r"[\w -]+", plain) or re.search(r"(?<!\w)_|_(?!\w)", plain):
                continue
            base = plain.lower().replace(" ", "-")
            value, suffix = base, 0
            while value in headings:
                suffix += 1
                value = f"{base}-{suffix}"
            headings.add(value)
        if explicit:
            custom.add(explicit[1])
    return headings | custom


def folders(root, path):
    if guard(root, path).exists():
        for child in sorted(path.iterdir()):
            if re.fullmatch(SLUG, child.name):
                if guard(root, child).is_dir():
                    yield child


def system_documents(root):
    systems, work = {}, {}
    for folder in folders(root, root / "systems"):
        if folder.name == "shared":
            continue
        readme = guard(root, folder / "README.md")
        source = readme.read_bytes().decode("utf-8")
        header = re.match(r"\A---\r?\n(.*?)\r?\n---(?:\r?\n|$)", source, re.DOTALL)
        values = re.findall(r"^system_id:[ \t]*([^\r\n]+)", header[1], re.MULTILINE) if header else []
        identifier = re.fullmatch(rf"""(['"]?)({SYSTEM_ID})\1""", values[0].strip()) if len(values) == 1 else None
        if not identifier or identifier[2] in systems:
            raise ValueError(f"{readme}: expected one unique system_id in frontmatter")
        system_id = identifier[2]
        start, end = block(readme, source, "system-work")
        systems[system_id] = (readme, source, start, end)
        directory = guard(root, folder / "docs" / "work")
        if directory.is_dir():
            for path in sorted(directory.glob("*.md")):
                if path.name.lower() != "readme.md":
                    content = guard(root, path).read_bytes().decode("utf-8")
                    work[path.as_posix()] = (path, system_id, title(path, content), anchors(content))
    return systems, work


def epic_documents(root):
    for product in folders(root, root / "2-offerings" / "products"):
        directory = guard(root, product / "epics")
        if directory.is_dir():
            yield from (
                guard(root, path) for path in sorted(directory.glob("*.md")) if path.name.lower() != "readme.md"
            )
            for folder in folders(root, directory):
                yield guard(root, folder / "README.md")


def gather_rows(root, systems, work):
    rows = defaultdict(dict)
    for epic in epic_documents(root):
        source = epic.read_bytes().decode("utf-8")
        epic_title = f"{epic.relative_to(root).parts[2]} / {title(epic, source)}"
        inline_anchors = anchors(source)
        start, end = block(epic, source, "implementation-work")
        for number, line in enumerate(source.splitlines()[start:end], start + 1):
            if not line.strip():
                continue
            match = WORK_LINK.fullmatch(line)
            if not match:
                raise ValueError(f"{epic}:{number}: expected - SYS-###: [Label](target)")
            system_id, label, destination = match.groups()
            url = urlsplit(destination)
            if url.scheme == "https" and url.hostname and not url.username and system_id not in systems:
                continue
            relative, fragment = unquote(url.path), unquote(url.fragment)
            if url.scheme or url.netloc or url.query or re.search(r"^/|[:\\\x00]", relative):
                raise ValueError(f"{epic}:{number}: use a relative local link or HTTPS for an external system")
            if system_id not in systems:
                raise ValueError(f"{epic}:{number}: unknown local system {system_id}")
            path = Path(os.path.normpath(epic.parent / relative)) if relative else epic
            key = (path, fragment)
            if not relative:
                valid_anchors = inline_anchors
            elif epic.name == "README.md" and path.parent == epic.parent:
                if path.name.lower() == "readme.md" or path.suffix != ".md":
                    raise ValueError(f"{epic}:{number}: companion must be a separate Markdown file")
                content = guard(root, path).read_bytes().decode("utf-8")
                valid_anchors = anchors(content)
            else:
                record = work.get(path.as_posix())
                if not record or record[1] != system_id:
                    raise ValueError(f"{epic}:{number}: link must target work owned by {system_id}")
                _, _, label, valid_anchors = record
                key = (path, "")
            if (not relative or fragment) and fragment not in valid_anchors:
                raise ValueError(f"{epic}:{number}: missing anchor #{fragment} in {path}")
            _, epics = rows[system_id].setdefault(key, (label, {}))
            epics[epic] = epic_title
    referenced = {path for records in rows.values() for path, _ in records}
    for path, owner, label, _ in work.values():
        if path not in referenced:
            rows[owner][path, ""] = (label, {})
    return rows


def link(readme, path, label, fragment=""):
    relative = Path(os.path.relpath(path, readme.parent)).as_posix()
    target = quote(relative) + ("#" + quote(fragment, safe="") if fragment else "")
    escaped = re.sub(r"([\\\[\]<>`])", r"\\\1", label)
    return f"[{escaped}]({target})"


def refresh(root, check):
    systems, work = system_documents(root)
    rows = gather_rows(root, systems, work)
    changes = []
    total = 0
    for system_id, (readme, source, start, end) in systems.items():
        lines = source.splitlines(keepends=True)
        newline = "\r\n" if lines[start - 1].endswith("\r\n") else "\n"
        generated = []
        for (path, fragment), (label, epics) in sorted(rows[system_id].items()):
            references = ", ".join(link(readme, epic, name) for epic, name in sorted(epics.items()))
            generated.append(f"- {link(readme, path, label, fragment)}" + (f" — {references}" if references else ""))
        total += len(generated)
        updated = "".join(lines[:start]) + newline.join(["", *(generated or [EMPTY]), "", ""]) + "".join(lines[end:])
        if updated != source:
            changes.append((readme, source, updated))
    for path, old, new in changes:
        print(f"{'Stale' if check else 'Refreshing'}: {path.relative_to(root)}")
        if not check:
            guard(root, path)
            if path.read_bytes() != old.encode("utf-8"):
                raise ValueError(f"{path}: changed during generation, retry")
            temp_path = None
            try:
                with NamedTemporaryFile(dir=path.parent, delete=False) as temporary:
                    temp_path = Path(temporary.name)
                    temporary.write(new.encode("utf-8"))
                if os.name == "posix":
                    temp_path.chmod(stat.S_IMODE(path.stat().st_mode))
                temp_path.replace(path)
            finally:
                if temp_path is not None:
                    temp_path.unlink(missing_ok=True)
    print(f"{len(systems)} systems, {total} work links, {len(changes)} {'stale' if check else 'updated'} READMEs")
    return int(check and bool(changes))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[2])
    parser.add_argument("--check", action="store_true", help="report stale READMEs without writing")
    args = parser.parse_args()
    try:
        return refresh(args.root.resolve(strict=True), args.check)
    except (OSError, ValueError) as error:
        print(error, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
