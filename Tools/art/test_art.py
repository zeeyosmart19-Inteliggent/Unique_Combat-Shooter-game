import pathlib, sys, unittest
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import art_data, mesh_rules as r
W = dict(name="SK_Weapon_10_Kestrel", tris=[28000, 9000, 4000, 1500], sockets=list(r.WEAPON_SOCKETS), materials=1, texture=2048, length=88)
K = dict(name="SM_City_Wall_Plain_01", size=(400, 20, 300), low=(0, -10, 0), tris=300, materials=1, collision=1)


class T(unittest.TestCase):
    def has(self, found, text): self.assertTrue(any(text in f for f in found), found)
    def test_data(self): self.assertEqual(art_data.problems(), [])
    def test_good(self): self.assertEqual((r.weapon(W), r.kit(K)), ([], []))
    def test_weapon_triangles(self): self.has(r.weapon({**W, "tris": [40000, 9000, 4000, 1500]}), "limit 30000")
    def test_weapon_lods(self): self.has(r.weapon({**W, "tris": [9000, 9000, 4000]}), "4 are needed"); self.has(r.weapon({**W, "tris": [9000, 9000, 4000, 100]}), "not smaller")
    def test_weapon_sockets(self): self.has(r.weapon({**W, "sockets": ["Back"]}), "Muzzle"); self.assertEqual(r.weapon({**W, "close": True, "sockets": ["Back", "Grip_L"]}), [])
    def test_weapon_scale(self): self.has(r.weapon({**W, "length": .88}), "wrong scale")
    def test_kit_grid(self): self.has(r.kit({**K, "size": (390, 20, 300)}), "multiple of 400"); self.has(r.kit({**K, "low": (-37, 0, 0)}), "off the 100 cm grid"); self.assertEqual(r.kit({**K, "size": (800, 20, 300)}), [])
    def test_kit_name(self): self.has(r.kit({**K, "name": "Wall1"}), "name must be")
    def test_kit_collision(self): self.has(r.kit({**K, "collision": 0}), "collision")
    def test_kit_nanite(self): self.has(r.kit({**K, "tris": 9000}), "without Nanite"); self.assertEqual(r.kit({**K, "tris": 9000, "nanite": True}), [])


if __name__ == "__main__": unittest.main()
