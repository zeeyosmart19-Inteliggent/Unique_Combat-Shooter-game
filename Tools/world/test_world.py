"""python3 Tools/world/test_world.py   The world files are current, valid and original, and bad layouts are refused."""
import copy, pathlib, struct, subprocess, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import gen_world as g
L, TYPES = g.load()


class World(unittest.TestCase):
    def test_files_are_current(self):
        r = subprocess.run([sys.executable, g.__file__, '--check'], capture_output=True, text=True); self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
    def test_layout_is_valid(self): self.assertEqual(g.validate(L, TYPES), [])
    def test_bad_layouts_are_refused(self):
        for change in (lambda d: d['pois'][1].update(x=d['pois'][0]['x'], y=d['pois'][0]['y']), lambda d: d['pois'][0]['buildings'].update(no_such_house=1)):
            d = copy.deepcopy(L); change(d); self.assertNotEqual(g.validate(d, TYPES), [])
    def test_placing_is_repeatable(self): self.assertEqual(g.place(L, TYPES), g.place(L, TYPES))
    def test_counts(self): self.assertEqual((len(L['pois']), len(L['secrets'])), (14, 8)); self.assertEqual(len({p['name'] for p in L['pois']}), 14)
    def test_heightmap(self):
        raw = (g.DATA / 'aurelia_1009.r16').read_bytes(); self.assertEqual(len(raw), 1009 * 1009 * 2); h = struct.unpack(f'<{1009 * 1009}H', raw)
        self.assertTrue(all(v < 32768 for v in h[:1009] + h[-1009:] + h[::1009] + h[1008::1009]), 'the edge must be sea')


if __name__ == '__main__': unittest.main()
