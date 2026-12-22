#!/usr/bin/env python3
"""PRD checks: required sections, unique requirement IDs with a known status, no unqualified 100-player claim."""
import pathlib, re, sys
SECTIONS = ('Core loop', 'Design pillars', 'Target audience', 'Supported platforms', 'Accessibility', 'Session flow',
            'Prototype requirements', 'Vertical slice requirements', 'Launch requirements', 'Capacity gate', 'Launch scope', 'Post-launch roadmap')
STATUS = {'done', 'not started', 'written, never compiled', 'tested locally only', 'rules tested only', 'greybox data only'}
HEDGE = re.compile(r'target|not |never|assum|test|up to|estimate', re.I)


def check(root):
    prd = (root / 'Docs/product/PRD.md').read_text(encoding='utf-8')
    err = [f'missing section: {s}' for s in SECTIONS if not re.search(rf'^## {re.escape(s)}\s*$', prd, re.M)]
    rows = re.findall(r'^\| ((?:PRO|VS|LCH)-\d+) \|[^|]*\| ([^|]*?) \|$', prd, re.M)
    ids = [i for i, _ in rows]
    err += [f'{i}: used twice' for i in sorted({i for i in ids if ids.count(i) > 1})]
    err += [f'{i}: unknown status "{s}"' for i, s in rows if s not in STATUS]
    err += [f'no {p} requirements' for p in ('PRO', 'VS', 'LCH') if not any(i.startswith(p) for i in ids)]
    for name in ('README.md', 'Docs/product/PRD.md'):
        for n, line in enumerate((root / name).read_text(encoding='utf-8').splitlines(), 1):
            if re.search(r'\b100[- ]players?\b', line) and not HEDGE.search(line): err.append(f'{name}:{n}: 100-player claim without a qualifier')
    return err, len(ids)


if __name__ == '__main__':
    problems, count = check(pathlib.Path(__file__).resolve().parent.parent)
    print('\n'.join(problems)); print(f'{count} requirements checked, {len(problems)} problems'); sys.exit(bool(problems))
