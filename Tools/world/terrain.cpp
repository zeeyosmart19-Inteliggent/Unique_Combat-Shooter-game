// UNIQUE COMBAT - Phase 06. Terrain for Aurelia: heightmap, layer masks, roads and measured reports.
// Started by gen_world.py, which turns Content-Data/world/layout.json into the plain text read here. Same input, same bytes.
// Metres. X east, Y south, sea level 0. Needs a C++17 compiler and zlib.
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <functional>
#include <iostream>
#include <map>
#include <queue>
#include <sstream>
#include <string>
#include <thread>
#include <vector>
#include <zlib.h>
using namespace std;
struct P2 { double x, y; };
struct Poi { string id, biome; double x, y, r, z = 0; };
struct Lake { double x, y, rx, ry, s, depth; };
struct RP { double x, y, s, w; };
struct Link { string id, type; double w; vector<P2> via; };
struct RoadPt { double x, y, z; bool bridge, tunnel; };
struct Road { string id, type; double w; vector<RoadPt> p; };
struct Mark { string id; double x, y, h; };
static int N; static double W, Step; static uint32_t Seed;
static vector<Poi> Pois; static vector<Lake> Lakes; static vector<vector<RP>> Rivers; static vector<Link> Links; static vector<Road> Roads; static vector<Mark> Marks;

static double sm(double a, double b, double x) { double t = clamp((x - a) / (b - a), 0., 1.); return t * t * (3 - 2 * t); }
static double hash2(int x, int y, uint32_t s) { uint32_t n = uint32_t(x) * 374761393u + uint32_t(y) * 668265263u + s * 2147483647u; n = (n ^ (n >> 13)) * 1274126177u; return ((n ^ (n >> 16)) & 0xFFFF) / 65535.; }
static double vn(double x, double y, uint32_t s) { double ix = floor(x), iy = floor(y), fx = x - ix, fy = y - iy; fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fy = fy * fy * fy * (fy * (fy * 6 - 15) + 10); int i = int(ix), j = int(iy);
	double a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s); return a + (b - a) * fx + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy; }
static double fbm(double x, double y, uint32_t s, int o) { double v = 0, a = 1, n = 0; for (int i = 0; i < o; ++i) { v += a * vn(x, y, s + i * 101); n += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 - 9.7; } return v / n; }

/** Positive inside the island. Metres to the coast, roughly. */
static double coast(double x, double y) { double a = atan2(y, x); double r = 1090 + 70 * sin(a * 3 + .6) + 38 * sin(a * 5 + 2.1) + 90 * (fbm(x / 260 + 9, y / 260 + 4, Seed + 7, 4) - .5) * 2; return min(r - hypot(x, y), W / 2 - 55 - max(fabs(x), fabs(y))); }
static double base(double x, double y) {
	const double c = coast(x, y), land = sm(0, 70, c);
	double h = 3 + 11 * sm(40, 320, c) + 14 * (fbm(x / 330, y / 330, Seed, 5) - .42) * sm(60, 300, c);
	// Farmland plains in the west are almost level.
	const double farm = (1 - sm(-520, -330, x)) * (1 - sm(330, 520, fabs(y - 80))); h = h * (1 - farm) + farm * (9 + 3 * fbm(x / 200, y / 200, Seed + 3, 3));
	// Mountain range in the north-east, along a line.
	{ const double t = clamp(((x - 260) * 680 + (y + 790) * 400) / (680. * 680 + 400. * 400), 0., 1.), d = hypot(x - 260 - 680 * t, y + 790 - 400 * t);
	  const double ridge = 1 - fabs(fbm(x / 210, y / 210, Seed + 31, 5) * 2 - 1); double calm = 1; for (auto& p : Pois) calm = min(calm, .22 + .78 * sm(p.r * .9, p.r * 2.6, hypot(x - p.x, y - p.y)));
	  h += (1 - sm(30, 430, d)) * sm(30, 300, c) * (38 + 175 * ridge * ridge * calm); }
	// Desert plateau in the south-east: steep edge, level top.
	{ const double d = hypot((x - 740) / 1.15, y - 470) + 50 * (fbm(x / 90, y / 90, Seed + 55, 4) - .5); const double m = 1 - sm(215, 262, d); h = h * (1 - m) + m * (44 + 3 * fbm(x / 70, y / 70, Seed + 5, 3)); }
	// Quarry pit country and forest hills.
	h += 26 * (1 - sm(120, 520, hypot(x + 480, y + 600))) * fbm(x / 120, y / 120, Seed + 77, 4);
	return land * max(h, 1.2 + 2 * land) - (1 - land) * (3 + 42 * sm(0, 260, -c));
}
struct Near { double d = 1e9, s = 0, w = 0; };
static Near river(double x, double y) { Near b; for (auto& r : Rivers) for (size_t i = 1; i < r.size(); ++i) { auto &A = r[i - 1], &B = r[i]; double dx = B.x - A.x, dy = B.y - A.y, t = clamp(((x - A.x) * dx + (y - A.y) * dy) / (dx * dx + dy * dy), 0., 1.), d = hypot(x - A.x - dx * t, y - A.y - dy * t); if (d < b.d) b = {d, A.s + (B.s - A.s) * t, A.w + (B.w - A.w) * t}; } return b; }
static double valley(double x, double y, double h) {
	const Near r = river(x, y); if (r.d < 220) { const double e = max(0., r.d - r.w / 2); h = min(h, r.s + 2 + e * .45); const double up = (1 - sm(25, 90, e)) * sm(0, 60, coast(x, y)); if (h < r.s + 2) h += (r.s + 2 - h) * up; }
	for (auto& l : Lakes) { const double e = hypot((x - l.x) / l.rx, (y - l.y) / l.ry), out = max(0., (e - 1) * min(l.rx, l.ry)); h = min(h, l.s + 1.5 + out * .5); if (h < l.s + 1.5) h += (l.s + 1.5 - h) * (1 - sm(25, 80, out)); }
	return h; }
static double pads(double x, double y, double h) { for (auto& p : Pois) { const double d = hypot(x - p.x, y - p.y); if (d < p.r * 2.1) { const double t = 1 - sm(p.r, p.r * 2.1, d); h += (p.z - h) * t; } } return h; }
static double carve(double x, double y, double h) {
	const Near r = river(x, y); const double hw = r.w / 2; if (r.d < hw + 10) { const double bed = r.s - 3.2 * max(0., 1 - pow(r.d / hw, 2)); h = r.d < hw ? min(h, bed) : min(h, r.s + (h - r.s) * sm(hw, hw + 10, r.d) + .2); }
	for (auto& l : Lakes) { const double e = hypot((x - l.x) / l.rx, (y - l.y) / l.ry); if (e < 1) h = min(h, l.s - l.depth * (1 - e * e)); else if (e < 1.2) h = min(h, l.s + .2 + (h - l.s) * sm(1, 1.2, e)); }
	return h; }
static double rough(double x, double y) { return carve(x, y, pads(x, y, valley(x, y, base(x, y)))); }

// ---- Roads: cheapest route on a 10 m grid, then smoothed, then graded.
static const double G = 10; static int GN; static vector<float> Grid; static vector<uint8_t> Wet;   // 0 dry, 1 river, 2 lake or sea
static int gi(double v) { return clamp(int(lround((v + W / 2) / G)), 0, GN - 1); }
static double gp(int i) { return i * G - W / 2; }
static vector<P2> route(P2 a, P2 b) {
	const int S = gi(a.y) * GN + gi(a.x), E = gi(b.y) * GN + gi(b.x); vector<float> D(size_t(GN) * GN, 1e18f); vector<int> F(D.size(), -1); priority_queue<pair<float, int>, vector<pair<float, int>>, greater<>> Q; D[S] = 0; Q.push({0, S});
	while (!Q.empty()) { auto [d, k] = Q.top(); Q.pop(); const int x = k % GN, y = k / GN; if (k == E) break; const double hx = hypot(x - E % GN, y - E / GN) * G; if (d - hx > D[k] + .01) continue;
		for (int dy = -2; dy <= 2; ++dy) for (int dx = -2; dx <= 2; ++dx) { if (!dx && !dy) continue; if ((dx % 2 == 0) && (dy % 2 == 0)) continue; const int nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= GN || ny >= GN) continue; const int m = ny * GN + nx; if (Wet[m] == 2) continue;
			const double L = hypot(dx, dy) * G, sl = fabs(Grid[m] - Grid[k]) / L; double c = L * (1 + pow(sl / .07, 2) * 1.2); if (Wet[m] == 1) c += L * 9; if (Grid[m] < 2.5) c += L * 3;
			if (D[k] + c < D[m]) { D[m] = float(D[k] + c); F[m] = k; Q.push({float(D[m] + hypot(nx - E % GN, ny - E / GN) * G), m}); } } }
	vector<P2> r; if (F[E] < 0) return r; for (int k = E; k >= 0; k = F[k]) r.push_back({gp(k % GN), gp(k / GN)}); reverse(r.begin(), r.end()); r.front() = a; r.back() = b; return r; }
static vector<P2> smooth(vector<P2> r) {
	for (int it = 0; it < 40; ++it) { auto q = r; for (size_t i = 1; i + 1 < r.size(); ++i) q[i] = {(r[i - 1].x + 2 * r[i].x + r[i + 1].x) / 4, (r[i - 1].y + 2 * r[i].y + r[i + 1].y) / 4}; r = q; }
	vector<P2> o{r[0]}; double left = 10; for (size_t i = 1; i < r.size(); ++i) { P2 a = r[i - 1]; double L = hypot(r[i].x - a.x, r[i].y - a.y), at = 0; while (L - at >= left) { at += left; o.push_back({a.x + (r[i].x - a.x) * at / L, a.y + (r[i].y - a.y) * at / L}); left = 10; } left -= L - at; }
	if (hypot(o.back().x - r.back().x, o.back().y - r.back().y) < 4) o.back() = r.back(); else o.push_back(r.back()); return o; }
static void grade(Road& R) {
	const double G0 = .10; auto& p = R.p; vector<double> lo(p.size(), -1e9), fix(p.size(), NAN);
	for (size_t i = 0; i < p.size(); ++i) { const Near r = river(p[i].x, p[i].y); if (p[i].tunnel) continue; p[i].z = max(2.5, rough(p[i].x, p[i].y)); if (r.d < r.w / 2 + 12) { p[i].bridge = true; lo[i] = r.s + 5; p[i].z = max(p[i].z, lo[i]); } for (auto& q : Pois) if (hypot(q.x - p[i].x, q.y - p[i].y) < q.r * 1.02) fix[i] = q.z; }
	for (int it = 0; it < 6000; ++it) { double worst = 0; for (size_t i = 0; i < p.size(); ++i) if (!isnan(fix[i]) && !p[i].bridge) p[i].z = fix[i]; for (size_t i = 1; i < p.size(); ++i) { const double L = max(1., hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y)), d = p[i].z - p[i - 1].z, e = fabs(d) - G0 * L; if (e > 1e-3) { worst = max(worst, e); const double m = e * .5 * (d > 0 ? 1 : -1); p[i - 1].z += m; p[i].z -= m; } } for (size_t i = 0; i < p.size(); ++i) p[i].z = max(p[i].z, lo[i]); if (worst < .02) break; }
}
static void parallel(int n, const function<void(int)>& f) { const int T = max(1u, thread::hardware_concurrency()); vector<thread> t; for (int k = 0; k < T; ++k) t.emplace_back([&, k] { for (int i = k; i < n; i += T) f(i); }); for (auto& x : t) x.join(); }
static void png(const string& path, int w, int h, int ch, const vector<uint8_t>& px) {
	vector<uint8_t> raw(size_t(h) * (size_t(w) * ch + 1)); for (int y = 0; y < h; ++y) { raw[size_t(y) * (size_t(w) * ch + 1)] = 0; copy_n(&px[size_t(y) * w * ch], size_t(w) * ch, &raw[size_t(y) * (size_t(w) * ch + 1) + 1]); }
	uLongf n = compressBound(raw.size()); vector<uint8_t> z(n); compress2(z.data(), &n, raw.data(), raw.size(), 6);
	ofstream o(path, ios::binary); auto be = [](uint32_t v) { return string{char(v >> 24), char(v >> 16), char(v >> 8), char(v)}; };
	auto chunk = [&](const string& t, const uint8_t* d, size_t l) { o << be(uint32_t(l)) << t; o.write(reinterpret_cast<const char*>(d), streamsize(l)); uLong c = crc32(0, reinterpret_cast<const Bytef*>(t.data()), 4); if (l) c = crc32(c, d, uInt(l)); o << be(uint32_t(c)); };
	o << "\x89PNG\r\n\x1a\n"; string hd = be(w) + be(h) + string{8, char(ch == 1 ? 0 : 2), 0, 0, 0}; chunk("IHDR", reinterpret_cast<const uint8_t*>(hd.data()), 13); chunk("IDAT", z.data(), n); chunk("IEND", nullptr, 0); }

int main(int argc, char** argv) {
	if (argc < 4) { cerr << "terrain <input> <output folder> <masks 0|1>\n"; return 2; }
	ifstream in(argv[1]); string line, out = argv[2]; const bool masks = atoi(argv[3]) != 0;
	while (getline(in, line)) { istringstream s(line); string k; s >> k; if (k == "size") s >> N >> W >> Seed; else if (k == "poi") { Poi p; s >> p.id >> p.biome >> p.x >> p.y >> p.r; Pois.push_back(p); } else if (k == "lake") { Lake l; s >> l.x >> l.y >> l.rx >> l.ry >> l.s >> l.depth; Lakes.push_back(l); } else if (k == "river") { vector<RP> r; RP p; while (s >> p.x >> p.y >> p.s >> p.w) r.push_back(p); Rivers.push_back(r); } else if (k == "road") { Link l; s >> l.id >> l.type >> l.w; P2 p; while (s >> p.x >> p.y) l.via.push_back(p); Links.push_back(l); } else if (k == "mark") { Mark m; s >> m.id >> m.x >> m.y >> m.h; Marks.push_back(m); } }
	Step = W / (N - 1);
	for (auto& p : Pois) { double s = 0; int n = 0; for (double a = 0; a < 6.28; a += .4) for (double r : {.2, .6, .9}) { s += valley(p.x + cos(a) * r * p.r, p.y + sin(a) * r * p.r, base(p.x + cos(a) * r * p.r, p.y + sin(a) * r * p.r)); ++n; } p.z = round(max(4., s / n) * 10) / 10; }
	// Neighbouring pads may not differ more than a 9% road between them can climb.
	for (int it = 0; it < 200; ++it) for (auto& a : Pois) for (auto& b : Pois) { const double room = (hypot(a.x - b.x, a.y - b.y) - a.r - b.r) * .09; if (a.z - b.z > room) { const double m = (a.z - b.z - room) / 2; a.z -= m; b.z += m; } }
	for (auto& p : Pois) p.z = round(p.z * 10) / 10;
	GN = int(W / G) + 1; Grid.resize(size_t(GN) * GN); Wet.resize(Grid.size());
	parallel(GN, [](int j) { for (int i = 0; i < GN; ++i) { const double x = gp(i), y = gp(j), h = rough(x, y); Grid[size_t(j) * GN + i] = float(h); const Near r = river(x, y); uint8_t w = h < 1 ? 2 : 0; for (auto& l : Lakes) if (hypot((x - l.x) / l.rx, (y - l.y) / l.ry) < 1.12) w = 2; if (w != 2 && r.d < r.w / 2 + 4) w = 1; if (w == 2 && r.d < r.w / 2 + 4 && h > -6) w = 1; Wet[size_t(j) * GN + i] = w; } });
	for (auto& l : Links) { Road R; R.id = l.id; R.type = l.type; R.w = l.w; if (l.type == "tunnel") { const double L = hypot(l.via[1].x - l.via[0].x, l.via[1].y - l.via[0].y); const double a = rough(l.via[0].x, l.via[0].y), b = rough(l.via[1].x, l.via[1].y); for (double t = 0; t <= L; t += 10) R.p.push_back({l.via[0].x + (l.via[1].x - l.via[0].x) * t / L, l.via[0].y + (l.via[1].y - l.via[0].y) * t / L, a + (b - a) * t / L, false, true}); Roads.push_back(R); continue; }
		vector<P2> r; for (size_t i = 1; i < l.via.size(); ++i) { auto q = route(l.via[i - 1], l.via[i]); if (q.empty()) { cerr << "no route for " << l.id << "\n"; return 3; } r.insert(r.end(), q.begin() + (i > 1), q.end()); } for (auto& p : smooth(r)) R.p.push_back({p.x, p.y, 0, false, false}); grade(R); Roads.push_back(R); }
	// Full resolution.
	vector<float> H(size_t(N) * N), RD(H.size(), 1e9f), RZ(H.size()), RW(H.size()); auto px = [&](int i) { return i * Step - W / 2; };
	for (auto& R : Roads) for (size_t k = 1; k < R.p.size(); ++k) { auto &A = R.p[k - 1], &B = R.p[k]; if (A.tunnel || (A.bridge && B.bridge)) continue; const double reach = R.w / 2 + 22; const int x0 = max(0, int((min(A.x, B.x) - reach + W / 2) / Step)), x1 = min(N - 1, int((max(A.x, B.x) + reach + W / 2) / Step)), y0 = max(0, int((min(A.y, B.y) - reach + W / 2) / Step)), y1 = min(N - 1, int((max(A.y, B.y) + reach + W / 2) / Step)); const double dx = B.x - A.x, dy = B.y - A.y, ll = max(.01, dx * dx + dy * dy);
		parallel(y1 - y0 + 1, [&](int q) { const int j = y0 + q; for (int i = x0; i <= x1; ++i) { const double x = px(i), y = px(j), t = clamp(((x - A.x) * dx + (y - A.y) * dy) / ll, 0., 1.); const float d = float(hypot(x - A.x - dx * t, y - A.y - dy * t) - R.w / 2); const size_t m = size_t(j) * N + i; if (d < RD[m]) { RD[m] = d; RZ[m] = float(A.z + (B.z - A.z) * t); RW[m] = float(R.w); } } }); }
	parallel(N, [&](int j) { for (int i = 0; i < N; ++i) { const double x = px(i), y = px(j); const size_t m = size_t(j) * N + i; double h = valley(x, y, base(x, y)); if (RD[m] < 20) h += (RZ[m] - h) * (1 - sm(1.5, 20, RD[m])); h = pads(x, y, h); H[m] = float(carve(x, y, h)); } });
	{ vector<uint16_t> o(H.size()); for (size_t i = 0; i < H.size(); ++i) o[i] = uint16_t(clamp(lround(32768 + H[i] * 128.), 0L, 65535L)); ofstream f(out + "/aurelia_" + to_string(N) + ".r16", ios::binary); f.write(reinterpret_cast<const char*>(o.data()), streamsize(o.size() * 2)); }
	auto slope = [&](int i, int j) { const int a = max(0, i - 1), b = min(N - 1, i + 1), c = max(0, j - 1), d = min(N - 1, j + 1); return atan(hypot((H[size_t(j) * N + b] - H[size_t(j) * N + a]) / ((b - a) * Step), (H[size_t(d) * N + i] - H[size_t(c) * N + i]) / ((d - c) * Step))) * 57.29578; };
	auto at = [&](double x, double y) { return H[size_t(clamp(int(lround((y + W / 2) / Step)), 0, N - 1)) * N + clamp(int(lround((x + W / 2) / Step)), 0, N - 1)]; };
	// Layer weights, sum 255, in the order of M_Landscape_Master.
	static const char* Names[] = {"grass", "forest", "sand", "wetsand", "rock", "snow", "road", "farmland"};
	auto weights = [&](int i, int j, double* w) { const double x = px(i), y = px(j), h = H[size_t(j) * N + i], s = slope(i, j), n = fbm(x / 40, y / 40, Seed + 91, 3) - .5; fill_n(w, 8, 0.); double left = 1; auto take = [&](int k, double v) { v = clamp(v, 0., 1.) * left; w[k] += v; left -= v; };
		take(6, 1 - sm(-1, 1.2, RD[size_t(j) * N + i])); take(4, sm(34, 43, s)); take(5, sm(125, 160, h + n * 40)); const Near r = river(x, y); take(3, max(1 - sm(.4, 1.6, h), 1 - sm(0, 4, r.d - r.w / 2))); take(2, max(1 - sm(2.5, 5.5, h + n * 2), 1 - sm(255, 330, hypot((x - 740) / 1.15, y - 470) + n * 60)));
		const double a = .12 * sin(y / 300), fx = x + a * 200 + 5000, fy = y + 5000, u = fmod(fx, 90), v = fmod(fy, 70); const int fi = int(fx / 90), fj = int(fy / 70); if (hypot((fi * 90 + 45 - 5000 + 800) / 330, (fj * 70 + 35 - 5000 - 80) / 300) + .35 * (hash2(fi, fj, Seed + 8) - .5) < 1) take(7, u > 6 && v > 6 && s < 10 ? 1 : 0); take(1, sm(.48, .6, fbm(x / 170, y / 170, Seed + 60, 4) + .28 * (1 - sm(150, 620, hypot(x + 480, y + 560))) - .06)); w[0] += left; };
	if (masks) { vector<vector<uint8_t>> L(8, vector<uint8_t>(H.size())); vector<uint8_t> sl(H.size()), rv(H.size()); parallel(N, [&](int j) { for (int i = 0; i < N; ++i) { double w[8]; weights(i, j, w); int sum = 0; const size_t m = size_t(j) * N + i; for (int k = 1; k < 8; ++k) { L[k][m] = uint8_t(lround(w[k] * 255)); sum += L[k][m]; } L[0][m] = uint8_t(max(0, 255 - sum)); sl[m] = uint8_t(min(255., slope(i, j) / 90 * 255)); const Near r = river(px(i), px(j)); rv[m] = r.d < r.w / 2 ? 255 : 0; } });
		vector<function<void()>> jobs; for (int k = 0; k < 8; ++k) jobs.push_back([&, k] { png(out + "/aurelia_layer_" + Names[k] + ".png", N, N, 1, L[k]); }); jobs.push_back([&] { png(out + "/aurelia_mask_slope.png", N, N, 1, sl); }); jobs.push_back([&] { png(out + "/aurelia_mask_river.png", N, N, 1, rv); }); parallel(int(jobs.size()), [&](int i) { jobs[i](); }); }
	// Map picture, slope heat map and view coverage, 1024 pixels.
	const int M = min(1024, N); auto mi = [&](int i) { return int(int64_t(i) * (N - 1) / (M - 1)); }; vector<uint8_t> map(size_t(M) * M * 3), heat(map.size()), view(map.size());
	static const double Col[8][3] = {{106, 146, 74}, {66, 104, 62}, {214, 190, 134}, {176, 156, 112}, {128, 122, 116}, {236, 240, 244}, {92, 90, 92}, {186, 168, 86}};
	parallel(M, [&](int j) { for (int i = 0; i < M; ++i) { const int a = mi(i), b = mi(j); const double x = px(a), y = px(b), h = H[size_t(b) * N + a]; const size_t m = (size_t(j) * M + i) * 3; double c[3]; bool wet = h < 0; const Near r = river(x, y); if (r.d < r.w / 2) wet = true; for (auto& l : Lakes) if (hypot((x - l.x) / l.rx, (y - l.y) / l.ry) < 1) wet = true;
		if (wet) { const double d = clamp(-h / 25, 0., 1.); c[0] = 70 - 45 * d; c[1] = 150 - 75 * d; c[2] = 176 - 56 * d; } else { double w[8]; weights(a, b, w); for (int q = 0; q < 3; ++q) { c[q] = 0; for (int k = 0; k < 8; ++k) c[q] += w[k] * Col[k][q]; } const double light = clamp(1 + (at(x - 4, y - 4) - at(x + 4, y + 4)) * -.055, .55, 1.35); for (double& q : c) q *= light; }
		const double s = slope(a, b); const double hc[3] = {s < 25 ? 60. : s < 45 ? 230. : 200., s < 25 ? 150. : s < 45 ? 180. : 50., 60.}; for (int q = 0; q < 3; ++q) { map[m + q] = uint8_t(clamp(c[q], 0., 255.)); heat[m + q] = uint8_t(h < 0 ? 30 + q * 30 : hc[q]); view[m + q] = uint8_t(map[m + q] * .35); } } });
	ofstream rep(out + "/measured.txt"); rep.precision(2); rep << fixed;
	auto sees = [&](const Mark& k, double x, double y) { const double z0 = at(k.x, k.y) + k.h, z1 = at(x, y) + 1.7, L = hypot(x - k.x, y - k.y); for (double t = 15; t < L; t += 6) { const double u = t / L; if (at(k.x + (x - k.x) * u, k.y + (y - k.y) * u) > z0 + (z1 - z0) * u) return false; } return true; };
	for (auto& k : Marks) { int v = 0, n = 0; for (int a = 0; a < 72; ++a) { const double x = k.x + cos(a * .0872665) * 500, y = k.y + sin(a * .0872665) * 500; if (fabs(x) > W / 2 || fabs(y) > W / 2 || at(x, y) < 0) continue; ++n; v += sees(k, x, y); } rep << "mark " << k.id << " " << at(k.x, k.y) << " " << (n ? 100. * v / n : 0) << "\n"; }
	parallel(M, [&](int j) { for (int i = 0; i < M; ++i) { const double x = px(mi(i)), y = px(mi(j)); if (at(x, y) < 0) continue; int n = 0; for (auto& k : Marks) if (hypot(x - k.x, y - k.y) < 900 && sees(k, x, y)) ++n; const size_t m = (size_t(j) * M + i) * 3; if (n) { view[m] = uint8_t(min(255, 60 + n * 45)); view[m + 1] = uint8_t(min(255, 70 + n * 35)); } } });
	png(out + "/aurelia_map.png", M, M, 3, map); png(out + "/aurelia_slope.png", M, M, 3, heat); png(out + "/aurelia_sightlines.png", M, M, 3, view);
	for (auto& p : Pois) { double lo = 1e9, hi = -1e9; for (double r = 0; r <= p.r; r += Step) for (double a = 0; a < 6.2832; a += .05) { const double h = at(p.x + cos(a) * r, p.y + sin(a) * r); lo = min(lo, h); hi = max(hi, h); } rep << "poi " << p.id << " " << p.z << " " << hi - lo << "\n"; }
	size_t land = 0, walk = 0; for (int j = 0; j < N; j += 4) for (int i = 0; i < N; i += 4) if (H[size_t(j) * N + i] > 0) { ++land; walk += slope(i, j) < 45; } double top = -1e9, low = 1e9; for (float h : H) { top = max<double>(top, h); low = min<double>(low, h); } double edge = -1e9; for (int i = 0; i < N; ++i) for (size_t m : {size_t(i), size_t(N - 1) * N + i, size_t(i) * N, size_t(i) * N + N - 1}) edge = max<double>(edge, H[m]);
	rep << "land " << land * 16. * Step * Step / 1e6 << " " << 100. * walk / land << " " << top << " " << low << " " << edge << "\n";
	for (auto& R : Roads) { double L = 0, g = 0, rad = 1e9, gs = 0; int br = 0; for (size_t k = 1; k < R.p.size(); ++k) { const double l = hypot(R.p[k].x - R.p[k - 1].x, R.p[k].y - R.p[k - 1].y); L += l; if (l > 2) g = max(g, fabs(R.p[k].z - R.p[k - 1].z) / l); br += R.p[k].bridge && !R.p[k - 1].bridge; if (!R.p[k].bridge && !R.p[k].tunnel) { const double here = slope(clamp(int((R.p[k].x + W / 2) / Step), 0, N - 1), clamp(int((R.p[k].y + W / 2) / Step), 0, N - 1)); if (here > 45) cerr << R.id << " steep ground at " << R.p[k].x << " " << R.p[k].y << " road " << R.p[k].z << " river " << river(R.p[k].x, R.p[k].y).d << "\n"; gs = max(gs, here); } if (k + 2 < R.p.size() && k > 1) { auto &a = R.p[k - 2], &b = R.p[k], &c = R.p[k + 2]; const double A = hypot(b.x - a.x, b.y - a.y), B = hypot(c.x - b.x, c.y - b.y), C = hypot(c.x - a.x, c.y - a.y), ar = fabs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2; if (ar > .5) rad = min(rad, A * B * C / (4 * ar)); } }
		rep << "road " << R.id << " " << R.type << " " << R.w << " " << L << " " << g * 100 << " " << rad << " " << br << " " << gs; for (auto& p : R.p) rep << " " << p.x << "," << p.y << "," << p.z << "," << (p.tunnel ? "t" : p.bridge ? "b" : "r"); rep << "\n"; }
	return 0; }
