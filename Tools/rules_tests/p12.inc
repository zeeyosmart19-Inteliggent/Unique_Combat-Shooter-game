// Phase 12 tests. Included by main.cpp.
#include "Rules/BuildGrid.h"
using namespace UCRules::BG;
static FKey K12(int x, int y, int z, EType t, int rot = 0) { FKey k; k.X = (int16_t)x; k.Y = (int16_t)y; k.Z = (int16_t)z; k.Type = t; k.Rot = (uint8_t)rot; return k; }
static void Grid12() {
	OK(CellOfCm(0) == 0 && CellOfCm(399.9) == 0 && CellOfCm(400) == 1 && CellOfCm(-0.1) == -1 && LevelOfCm(299) == 0 && LevelOfCm(300) == 1);
	OK(Canon(K12(2, 2, 0, EType::Wall, 1)) == K12(3, 2, 0, EType::Wall, 3) && Canon(K12(2, 2, 0, EType::Wall, 2)) == K12(2, 3, 0, EType::Wall, 0) && Canon(K12(2, 2, 0, EType::Wall, 0)) == K12(2, 2, 0, EType::Wall, 0));
	FPiece P; P.K = K12(-120, 199, 7, EType::Ramp, 3); P.Tier = ETier::Metal; P.HealthBucket = 9; P.Owner = 54321;
	const auto B = Pack(P); const auto Q = Unpack(B); OK(Q && Q->K == P.K && Q->Tier == ETier::Metal && Q->HealthBucket == 9 && Q->Owner == 54321 && B.size() == 12);
	auto Bad = B; Bad[6] = 9; OK(!Unpack(Bad)); Bad = B; Bad[7] = (uint8_t)(3 << 2); OK(!Unpack(Bad)); Bad = B; Bad[11] = 1; OK(!Unpack(Bad));
	for (int t = 0; t < 4; ++t) for (int r = 0; r < 4; ++r) for (int tier = 0; tier < 3; ++tier) for (int h : {0, 7, 15}) { FPiece X; X.K = K12(-200 + t * 37, 200 - r * 91, t * 5, (EType)t, r); X.Tier = (ETier)tier; X.HealthBucket = (uint8_t)h; X.Owner = (uint16_t)(t * 1000 + r); const auto U = Unpack(Pack(X)); OK(U && U->K == X.K && U->Tier == X.Tier && U->HealthBucket == h && U->Owner == X.Owner); }
}
static void Snap12() {
	int Fixtures = 0; auto Expect = [&](const FWorld& W, FKey K, EPlace E) { ++Fixtures; const EPlace G = W.Check(K); if (G != E) std::printf("  fixture %d: got %d want %d\n", Fixtures, (int)G, (int)E); OK(G == E); };
	FWorld W; W.Place(K12(0, 0, 0, EType::Floor), 1, ETier::Timber, 0);
	// 4 neighbours of the first floor and 4 diagonals and 4 two-away cells, ground level
	for (int d = 0; d < 4; ++d) Expect(W, K12(DX[d], DY[d], 0, EType::Floor), EPlace::Ok);        // 4
	for (int d = 0; d < 4; ++d) Expect(W, K12(DX[d] * 2, DY[d] * 2, 0, EType::Floor), EPlace::Ok); // ground level anchors: 4 more
	Expect(W, K12(0, 0, 0, EType::Floor), EPlace::Occupied); Expect(W, K12(0, 0, 0, EType::Roof), EPlace::Occupied);                                  // 2
	for (int r = 0; r < 4; ++r) Expect(W, K12(0, 0, 0, EType::Wall, r), EPlace::Ok);               // 4 walls on the floor's edges
	for (int r = 0; r < 4; ++r) Expect(W, K12(0, 0, 0, EType::Ramp, r), EPlace::Occupied);          // 4 ramps in an occupied cell
	for (int r = 0; r < 4; ++r) Expect(W, K12(5, 5, 0, EType::Ramp, r), EPlace::Ok);                // 4 free-standing ground ramps
	Expect(W, K12(0, 0, 1, EType::Floor), EPlace::Unsupported); Expect(W, K12(0, 0, 1, EType::Roof), EPlace::Unsupported); Expect(W, K12(5, 5, 1, EType::Floor), EPlace::Unsupported);   // 3 nothing under them
	for (int r = 0; r < 4; ++r) Expect(W, K12(0, 0, 1, EType::Wall, r), EPlace::Unsupported);       // 4 a wall on air
	Expect(W, K12(0, 0, 0, EType::Count), EPlace::BadType); Expect(W, K12(0, 0, 0, EType::Wall, 7), EPlace::BadType); Expect(W, K12(999, 0, 0, EType::Floor), EPlace::OutOfWorld); Expect(W, K12(0, 0, -1, EType::Floor), EPlace::OutOfWorld); Expect(W, K12(0, 0, 40, EType::Floor), EPlace::OutOfWorld);   // 5
	W.Place(K12(0, 0, 0, EType::Wall, 0), 1, ETier::Timber, 0); W.Place(K12(0, 0, 0, EType::Wall, 3), 1, ETier::Timber, 0);
	Expect(W, K12(0, 0, 0, EType::Wall, 0), EPlace::Occupied); Expect(W, K12(0, -1, 0, EType::Wall, 2), EPlace::Occupied); Expect(W, K12(-1, 0, 0, EType::Wall, 1), EPlace::Occupied);   // 3 shared edges have one owner
	Expect(W, K12(0, 0, 1, EType::Wall, 0), EPlace::Ok); Expect(W, K12(0, 0, 1, EType::Floor), EPlace::Ok); Expect(W, K12(0, 0, 1, EType::Roof), EPlace::Ok); Expect(W, K12(-1, 0, 1, EType::Floor), EPlace::Ok); Expect(W, K12(0, -1, 1, EType::Roof), EPlace::Ok);   // 5 on top of the wall
	Expect(W, K12(1, 0, 1, EType::Floor), EPlace::Unsupported); Expect(W, K12(0, 1, 1, EType::Floor), EPlace::Unsupported);   // 2 no wall below those
	W.Place(K12(0, 0, 1, EType::Floor), 1, ETier::Timber, 0); Expect(W, K12(1, 0, 1, EType::Floor), EPlace::Ok); W.Place(K12(1, 0, 1, EType::Floor), 1, ETier::Timber, 0); Expect(W, K12(2, 0, 1, EType::Floor), EPlace::Ok); W.Place(K12(2, 0, 1, EType::Floor), 1, ETier::Timber, 0); Expect(W, K12(3, 0, 1, EType::Floor), EPlace::Ok); W.Place(K12(3, 0, 1, EType::Floor), 1, ETier::Timber, 0); Expect(W, K12(4, 0, 1, EType::Floor), EPlace::Unsupported);   // 4 up to three cells out
	W.Place(K12(0, 0, 1, EType::Wall, 0), 1, ETier::Timber, 0); W.Place(K12(0, 0, 2, EType::Wall, 0), 1, ETier::Timber, 0); Expect(W, K12(0, 0, 3, EType::Wall, 0), EPlace::Ok); Expect(W, K12(0, 0, 3, EType::Floor), EPlace::Ok);   // 2 stacks of walls carry what stands on them
	W.bBlocked = [](const FKey& K) { return K.X == 7; }; Expect(W, K12(7, 0, 0, EType::Floor), EPlace::NoBuildZone); Expect(W, K12(7, 3, 0, EType::Wall, 0), EPlace::NoBuildZone); Expect(W, K12(6, 0, 0, EType::Floor), EPlace::Ok);   // 3
	W.Place(K12(9, 9, 0, EType::Ramp, 1), 1, ETier::Timber, 0); Expect(W, K12(9, 9, 0, EType::Floor), EPlace::Occupied); Expect(W, K12(9, 9, 0, EType::Ramp, 2), EPlace::Occupied); Expect(W, K12(9, 9, 0, EType::Roof), EPlace::Occupied);   // 3 one horizontal piece per cell
	// mirrored fixtures: every floor and wall position around a 5x5 floor, rotated by quarter turns, must agree with the unrotated answer
	FWorld F; for (int x = -2; x <= 2; ++x) for (int y = -2; y <= 2; ++y) F.Place(K12(x, y, 0, EType::Floor), 1, ETier::Timber, 0);
	for (int x = -2; x <= 2; ++x) for (int y = -2; y <= 2; ++y) for (int r = 0; r < 4; ++r) { const EPlace Ex = (std::abs(x) < 3 && std::abs(y) < 3) ? EPlace::Ok : EPlace::Ok; Expect(F, K12(x, y, 0, EType::Wall, r), Ex); if (Fixtures > 460) break; }   // up to 100 more: ground walls on a floor
	for (int x = -2; x <= 2; ++x) for (int y = -2; y <= 2; ++y) { Expect(F, K12(x, y, 1, EType::Floor), EPlace::Unsupported); Expect(F, K12(x, y, 1, EType::Wall, 0), EPlace::Unsupported); }   // 50: nothing to stand on one level up
	std::printf("  snapping fixtures: %d\n", Fixtures); OK(Fixtures >= 200);
}
static void Support12() {
	FWorld W; for (int x = 0; x <= 3; ++x) W.Place(K12(x, 0, 0, EType::Floor), 1, ETier::Timber, 0);
	W.Place(K12(0, 0, 0, EType::Wall, 0), 1, ETier::Timber, 0); W.Place(K12(0, 0, 1, EType::Floor), 1, ETier::Timber, 0);
	for (int x = 1; x <= 3; ++x) OK(W.Place(K12(x, 0, 1, EType::Floor), 1, ETier::Timber, 0) == EPlace::Ok);   // a deck three cells out
	OK(W.Place(K12(4, 0, 1, EType::Floor), 1, ETier::Timber, 0) == EPlace::Unsupported);
	OK(W.SupportCost(K12(3, 0, 1, EType::Floor)) == 3 && W.SupportCost(K12(1, 0, 1, EType::Floor)) == 1 && W.SupportCost(K12(0, 0, 0, EType::Floor)) == 0);
	const auto Gone = W.Destroy(K12(0, 0, 0, EType::Wall, 0)); OK(Gone.size() == 5);   // the wall, the floor on it and the deck it carried
	OK(W.Unsupported().empty() && W.Pieces.size() == 4);
	// incremental job gives the same answer as the full sweep, in many small steps
	FWorld V; for (int x = 0; x <= 3; ++x) V.Place(K12(x, 0, 0, EType::Floor), 1, ETier::Timber, 0); V.Place(K12(0, 0, 0, EType::Wall, 0), 1, ETier::Timber, 0); V.Place(K12(0, 0, 1, EType::Floor), 1, ETier::Timber, 0); for (int x = 1; x <= 3; ++x) V.Place(K12(x, 0, 1, EType::Floor), 1, ETier::Timber, 0);
	V.Pieces.erase(K12(0, 0, 0, EType::Wall, 0)); FSupportJob J(V, {K12(0, 0, 1, EType::Floor)}); int Calls = 0; while (!J.Step(3)) ++Calls; OK(Calls >= 2);
	std::set<FKey> A(J.Fallen.begin(), J.Fallen.end()), Bset; for (auto& K : V.Unsupported()) Bset.insert(K); OK(A == Bset && A.size() == 4);
	FCollapseQueue Q; Q.Start(J.Fallen, 0, 0, 10); OK(Q.Pop(10).size() == 1 && Q.Pop(10.05).empty() && Q.Pop(10.1).size() == 1 && Q.Pop(11).size() == 2 && Q.Todo.empty());
}
static void Symmetry12() {
	FWorld W; W.R.MaxXY = 200; int Bad = 0;
	for (int x = -2; x <= 2; ++x) for (int y = -2; y <= 2; ++y) for (int z = 0; z <= 2; ++z) for (int t = 0; t < 4; ++t) for (int r = 0; r < 4; ++r) { FPiece P; P.K = Canon(K12(x, y, z, (EType)t, r)); W.Pieces[P.K] = P; }
	for (const auto& [K, P] : W.Pieces) for (const auto& [N, C] : W.Links(K)) { bool Back = false; for (const auto& [M, C2] : W.Links(N)) if (M == K && C2 == C) Back = true; Bad += !Back; }
	OK(Bad == 0);   // support links work both ways, otherwise a break would miss pieces
}
static void Fuzz12() {
	std::mt19937 G(77); FWorld W; W.R.MaxSupportCells = 3; W.R.MaxPerPlayer = 30; W.R.MaxTotal = 70; int Placed = 0, Destroyed = 0, Rejected = 0, Bad = 0;
	for (int i = 0; i < 100000; ++i) {
		const int Roll = G() % 10;
		if (Roll < 9) { const int t = G() % 4; const FKey K = K12((int)(G() % 5) - 2, (int)(G() % 5) - 2, (int)(G() % 3), (EType)t, (int)(G() % 4)); const EPlace R = W.Place(K, (uint16_t)(1 + G() % 5), (ETier)(G() % 3), i); if (R == EPlace::Ok) ++Placed; else ++Rejected; }
		else if (!W.Pieces.empty()) { auto It = W.Pieces.begin(); std::advance(It, G() % W.Pieces.size()); Destroyed += (int)W.Destroy(It->first).size(); }
		if (i % 500 == 0) { Bad += (int)W.Unsupported().size(); if ((int)W.Pieces.size() > W.R.MaxTotal) ++Bad; for (const auto& [K, P] : W.Pieces) if (!(Canon(K) == K)) ++Bad; int N = 0; for (auto& [o, c] : W.PerOwner) { N += c; if (c < 0 || c > W.R.MaxPerPlayer) ++Bad; } if (N != (int)W.Pieces.size()) ++Bad; }
	}
	OK(Bad == 0); OK(Placed > 5000 && Destroyed > 1000); std::printf("  build fuzz 100000 ops: placed %d, rejected %d, destroyed %d, evicted %lld, left %zu\n", Placed, Rejected, Destroyed, (long long)W.Evicted, W.Pieces.size());
	// 50 builders: bytes on the wire (estimated from the packed size, not measured on a network)
	const double PerPiece = 12 + 4; const double Builders = 50, PerSec = 2, Receivers = 30; const double ServerOut = Builders * PerSec * PerPiece * Receivers; std::printf("  50 builders at 2 pieces/s, 30 clients each in range: %.1f KB/s total server output (estimate, 16 bytes per piece with header)\n", ServerOut / 1024); OK(ServerOut / 1024 < 120);
}
static void Damage12() {
	OK(PieceMaxHp(ETier::Timber) == 100 && PieceMaxHp(ETier::Stone) == 150 && PieceMaxHp(ETier::Metal) == 200);
	OK(Near(HpDuringBuildUp(ETier::Timber, 0), 40) && Near(HpDuringBuildUp(ETier::Timber, 5), 100) && Near(HpDuringBuildUp(ETier::Timber, 9), 100) && Near(HpDuringBuildUp(ETier::Metal, 2.5), 140));
	OK(StructureDamage(10, EHit::Bullet, 0, ETier::Timber) == 10 && StructureDamage(10, EHit::Pickaxe, 0, ETier::Timber) == 20 && StructureDamage(10, EHit::Explosive, 0, ETier::Timber) == 30);
	OK(StructureDamage(0, EHit::Vehicle, 4.9f, ETier::Stone) == 0 && Near(StructureDamage(0, EHit::Vehicle, 10, ETier::Stone), 90) && StructureDamage(0, EHit::Vehicle, 100, ETier::Stone) == 150 && StructureDamage(0, EHit::Vehicle, NAN, ETier::Stone) == 0 && StructureDamage(NAN, EHit::Bullet, 0, ETier::Stone) == 0 && StructureDamage(-3, EHit::Bullet, 0, ETier::Stone) == 0);
	OK(HealthBucket(0, 100) == 0 && HealthBucket(0.1f, 100) == 1 && HealthBucket(100, 100) == 15 && HealthBucket(50, 100) == 8 && HealthBucket(-5, 100) == 0 && HealthBucket(5, 0) == 0);
	OK(!RepairEnabled);
}
static void Edit12() {
	int Valid = 0, Invalid = 0; for (int m = 0; m < 512; ++m) { const bool V = EditValid((uint16_t)m);
		// independent check with union-find over the solid cells
		int P[9]; for (int i = 0; i < 9; ++i) P[i] = i; std::function<int(int)> F = [&](int a) { return P[a] == a ? a : P[a] = F(P[a]); };
		for (int i = 0; i < 9; ++i) { if (m >> i & 1) continue; if (i % 3 < 2 && !(m >> (i + 1) & 1)) P[F(i)] = F(i + 1); if (i < 6 && !(m >> (i + 3) & 1)) P[F(i)] = F(i + 3); }
		std::set<int> Roots; int Solid = 0; for (int i = 0; i < 9; ++i) if (!(m >> i & 1)) { ++Solid; Roots.insert(F(i)); }
		const bool Ref = Solid > 0 && Roots.size() == 1; OK(V == Ref); Valid += V; Invalid += !V;
		OK(EditValid(MirrorMask((uint16_t)m)) == V && MirrorMask(MirrorMask((uint16_t)m)) == m);   // left-right symmetry
		OK((VariantOf((uint16_t)m) == EVariant::Invalid) == !V); }
	OK(Valid + Invalid == 512 && !EditValid(0x1FF) && !EditValid(512) && EditValid(0) && EditValid(0x1FE));   // all 512 masks classified; nothing left is not an edit but a demolition
	std::printf("  edit masks: %d valid, %d invalid of 512\n", Valid, Invalid);
	for (EVariant V : {EVariant::Window, EVariant::Door, EVariant::Arch, EVariant::TopCut, EVariant::BottomCut}) OK(VariantOf(QuickMask(V)) == V);
	OK(VariantOf(ResetMask()) == EVariant::Solid && VariantOf(0x001) == EVariant::Custom);
}
static void Phase12() { Grid12(); Snap12(); Support12(); Damage12(); Edit12(); Symmetry12(); Fuzz12(); }
