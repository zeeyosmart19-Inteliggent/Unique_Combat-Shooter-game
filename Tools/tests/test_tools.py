#!/usr/bin/env python3
"""python3 Tools/tests/test_tools.py   Tests for the repository checks themselves."""
import pathlib, shutil, subprocess, sys, tempfile, unittest
TOOLS = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(TOOLS))
import check_assets, lint_docs

ADR = '# ADR\nStatus: Accepted\nContext: a\nDecision: b\nConsequences: c\n'


class Base(unittest.TestCase):
    def setUp(self):
        self.r = pathlib.Path(tempfile.mkdtemp()); self.addCleanup(shutil.rmtree, self.r)
        self.put('Docs/standards/naming.md', '# Naming\nAsset prefixes: SM_ static mesh, T_ texture.\n')
        self.put('.gitattributes', '*.uasset filter=lfs\n*.umap filter=lfs\n')

    def put(self, p, data=''):
        f = self.r / p; f.parent.mkdir(parents=True, exist_ok=True); f.write_bytes(data if isinstance(data, bytes) else data.encode()); return f


class Docs(Base):
    def has(self, text): self.assertTrue(any(text in e for e in lint_docs.check(self.r)), (text, lint_docs.check(self.r)))

    def test_good(self):
        self.put('Docs/decisions/ADR-0001-x.md', ADR)
        self.put('Docs/decisions/ADR-0002-y.md', '# B\n\n## Status\n\nAccepted\n\n## Context\nx\n## Decision\nx\n## Consequences\nx\n')
        self.put('Docs/a.md', '# A\n[n](standards/naming.md#x) [w](https://x.y)\n```bash\n# comment\n```\n')
        self.assertEqual(lint_docs.check(self.r), [])

    def test_missing_section(self): self.put('Docs/decisions/ADR-0001-x.md', ADR.replace('Context: a\n', '')); self.has('missing or empty Context')
    def test_empty_section(self): self.put('Docs/decisions/ADR-0001-x.md', '# A\n## Status\n\n## Context\nx\n## Decision\nx\n## Consequences\nx\n'); self.has('empty Status')
    def test_empty_inline(self): self.put('Docs/decisions/ADR-0001-x.md', ADR.replace('Context: a', 'Context:')); self.has('empty Context')
    def test_no_title(self): self.put('Docs/a.md', 'hello'); self.has('must start')
    def test_link(self): self.put('Docs/a.md', '# A\n[x](gone.md)'); self.has('broken link')
    def test_duplicate(self): self.put('Docs/ADR-0001-x.md', ADR); self.put('Docs/ADR-0001-y.md', ADR); self.has('used twice')


class Assets(Base):
    def has(self, text): self.assertTrue(any(text in e for e in check_assets.check(self.r)[0]), (text, check_assets.check(self.r)[0]))

    def test_good(self):
        self.put('Game/Content/UC/Props/SM_Crate.uasset', b'\0x'); self.put('Game/Content/UC/L_Aurelia.umap', b'\0')
        self.assertEqual(check_assets.check(self.r)[0], [])

    def test_prefix(self): self.put('Game/Content/UC/Crate.uasset', b'\0'); self.has('must start with')
    def test_map_prefix(self): self.put('Game/Content/UC/SM_Map.umap', b'\0'); self.has('must start with L_')
    def test_folder(self): self.put('Game/Content/Pack/SM_A.uasset', b'\0'); self.has('belong in')
    def test_binary(self): self.put('x.bin', b'a\0b'); self.has('outside Git LFS')

    def test_size(self):
        with self.put('Game/Content/UC/SM_Big.uasset').open('wb') as f: f.truncate(check_assets.LIMIT + 1)   # sparse
        self.has('over the 200 MB')

    def test_pointer_size(self):
        self.put('Game/Content/UC/SM_Big.uasset', f'version https://git-lfs.github.com/spec/v1\noid sha256:{"0" * 64}\nsize 300000000\n'); self.has('over the 200 MB')

    def test_committed_without_lfs(self):
        self.put('Game/Content/UC/SM_A.uasset', b'\0real bytes')
        for a in (['init', '-q'], ['-c', 'filter.lfs.clean=cat', '-c', 'filter.lfs.required=false', 'add', '.']): subprocess.run(['git', '-C', str(self.r), *a], check=True, capture_output=True)
        self.has('committed without Git LFS')


if __name__ == '__main__': unittest.main()
