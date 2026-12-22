#!/usr/bin/env python3
"""Asset checks: size limit, binaries in Git LFS, name prefixes from Docs/standards/naming.md. Usage: check_assets.py [repo root]
Inside a git repository only tracked files are checked, and their stored content must be a real LFS pointer.
Folders that .gitattributes marks "!filter" (after the LFS lines) are stored as normal git files on purpose and are not held to the LFS rules."""
import fnmatch, os, pathlib, re, subprocess, sys
LIMIT = 200 * 1024 * 1024
SKIP = {'.git', 'node_modules', 'Intermediate', 'Saved', 'DerivedDataCache', 'Binaries', 'Build-Output', '__pycache__'}
POINTER = b'version https://git-lfs.github.com/spec/v1'


def git(root, *a):
    return subprocess.run(['git', '-C', str(root), *a], capture_output=True)


def prefixes(root):
    line = re.search(r'Asset prefixes:(.*)', (root / 'Docs/standards/naming.md').read_text())
    found = set(re.findall(r'\b([A-Z]{1,4}_)(?= )', line[1])) if line else set()
    if not found: raise SystemExit('no prefixes found in Docs/standards/naming.md')
    return found


def check(root):
    err, ok = [], prefixes(root)
    top = git(root, 'rev-parse', '--show-toplevel')
    tracked = top.returncode == 0 and pathlib.Path(top.stdout.decode().strip()).resolve() == root.resolve()
    if tracked: files = [root / p for p in git(root, 'ls-files', '-z').stdout.decode().split('\0') if p]
    else: files = [pathlib.Path(d) / f for d, dirs, fs in os.walk(root) if not dirs.__setitem__(slice(None), [x for x in dirs if x not in SKIP]) for f in fs]
    attrs = (root / '.gitattributes').read_text() if (root / '.gitattributes').exists() else ''
    lfs = [l.split()[0] for l in attrs.splitlines() if 'filter=lfs' in l]
    keep = [l.split()[0] for l in attrs.splitlines() if l.strip() and not l.lstrip().startswith('#') and '!filter' in l.split()[1:]]
    for f in sorted(files):
        if not f.is_file(): continue
        rel = f.relative_to(root)
        size = f.stat().st_size
        with f.open('rb') as h: head = h.read(8192)
        pointer = head.startswith(POINTER)
        if pointer and (m := re.search(rb'^size (\d+)', head, flags=re.M)): size = int(m[1])
        if f.suffix in ('.uasset', '.umap', '.ubulk') and size > LIMIT: err.append(f'{rel}: {size / 1048576:.0f} MB is over the 200 MB limit')
        normal = any(fnmatch.fnmatch(rel.as_posix(), p) for p in keep)   # stored as normal git files on purpose
        in_lfs = not normal and any(fnmatch.fnmatch(f.name, p) for p in lfs)
        if not in_lfs and not normal and b'\0' in head: err.append(f'{rel}: binary file outside Git LFS; add *{f.suffix} to .gitattributes')
        if in_lfs and tracked and size and not git(root, 'cat-file', 'blob', f':{rel.as_posix()}').stdout.startswith(POINTER): err.append(f'{rel}: committed without Git LFS; run "git lfs install" and add it again')
        parts = rel.parts
        if parts[:2] == ('Game', 'Content') and f.suffix in ('.uasset', '.umap') and not {'Developers', '__ExternalActors__', '__ExternalObjects__'} & set(parts):
            want = {'L_'} if f.suffix == '.umap' else ok
            if not any(f.stem.startswith(p) for p in want) and not f.stem.endswith('_BuiltData'): err.append(f'{rel}: name must start with {" ".join(sorted(want)) if len(want) == 1 else "a prefix from naming.md"}')
            if parts[2:3] != ('UC',): err.append(f'{rel}: project assets belong in Game/Content/UC/')
    return err, len(files)


if __name__ == '__main__':
    problems, n = check(pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent))
    print('\n'.join(problems)); print(f'{n} files checked, {len(problems)} asset problems'); sys.exit(bool(problems))
