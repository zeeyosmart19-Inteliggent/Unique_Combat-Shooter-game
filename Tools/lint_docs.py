#!/usr/bin/env python3
"""Docs checks: ADR sections, one title per file, local links resolve. Usage: lint_docs.py [repo root]"""
import pathlib, re, sys
NEED = ('Status', 'Context', 'Decision', 'Consequences')


def check(root):
    err, docs = [], root / 'Docs'
    files = sorted(docs.rglob('*.md'))
    if not files: return ['Docs has no Markdown files']
    for f in files:
        rel, text = f.relative_to(root), f.read_text(encoding='utf-8')
        prose = re.sub(r'^(```|~~~).*?^\1', '', text, flags=re.S | re.M)
        first = next((l for l in text.splitlines() if l.strip()), '')
        if not re.match(r'# \S', first): err.append(f'{rel}: must start with a "# Title"')
        if len(re.findall(r'^# \S', prose, flags=re.M)) > 1: err.append(f'{rel}: more than one "# Title"')
        if f.name.startswith('ADR-'):
            if not re.fullmatch(r'ADR-\d{4}-[a-z0-9-]+\.md', f.name): err.append(f'{rel}: name must be ADR-0000-short-name.md')
            for n in NEED:   # "Status: Accepted" or "## Status", with text after it
                if not re.search(rf'^(?:{n}(?: \([^)]*\))?:[ \t]*\S|#+ {n}[ \t]*\n+(?!#)\S)', prose, flags=re.M): err.append(f'{rel}: missing or empty {n}')
        for link in re.findall(r'\]\(([^)\s]+)\)', re.sub(r'`[^`\n]*`', '', prose)):
            target = link.split('#')[0]
            if target and not re.match(r'[a-z]+:', target) and not (f.parent / target).exists(): err.append(f'{rel}: broken link {link}')
    ids = [f.name[:8] for f in files if f.name.startswith('ADR-')]
    err += [f'{i}: number used twice' for i in sorted({i for i in ids if ids.count(i) > 1})]
    return err


if __name__ == '__main__':
    root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent)
    problems = check(root)
    print('\n'.join(problems)); print(f'{len(problems)} documentation problems'); sys.exit(bool(problems))
