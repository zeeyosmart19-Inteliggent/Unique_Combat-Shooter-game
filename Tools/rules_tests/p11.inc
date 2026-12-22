// Phase 11 tests. Included by main.cpp.
#include "Rules/Harvest.h"
static void Harvest11() {
	FHarvestRow R; R.Id = 7; R.MaxHealth = 100; R.TotalYield = 50; R.Stages = 4; FHarvestState S = Fresh(R); int Total = 0, Hits = 0, Weak = 0; uint8_t LastStage = 0; bool Mono = true;
	while (!S.bGone && Hits < 100) { const double Spot = WeakSpotAngle(99, R.Id, S.Stage); const bool Aim = Hits % 2 == 0; const auto H = ApplyHarvest(R, S, 20, 0, 99, Aim ? Spot : Spot + 90); ++Hits; Total += H.Yield; Weak += H.bWeak; Mono &= H.NewStage >= LastStage; LastStage = H.NewStage; }
	OK(S.bGone && Total == 50 && S.Paid == 50 && Mono && Weak >= 1 && Hits < 10);   // total is exact; weak spots speed it up
	FHarvestState S2 = Fresh(R); int T2 = 0; while (!S2.bGone) T2 += ApplyHarvest(R, S2, 7.3f, 0, 5, 1000.0 + 0.0).Yield; OK(T2 == 50);   // awkward damage never loses points
	OK(WeakSpotAngle(1, 7, 0) != WeakSpotAngle(1, 7, 1) && WeakSpotAngle(1, 7, 0) == WeakSpotAngle(1, 7, 0) && WeakSpotAngle(2, 7, 0) != WeakSpotAngle(1, 7, 0));
	OK(HitWeakSpot(359, 1, 5) && !HitWeakSpot(180, 1, 5) && HitWeakSpot(1, 359, 5) && !HitWeakSpot(NAN, 1, 5));
	R.MinToolTier = 2; FHarvestState A = Fresh(R); auto H = ApplyHarvest(R, A, 20, 1, 1, 0); OK(H.bRejected && A.Health == 100); OK(!ApplyHarvest(R, A, 20, 2, 1, 0).bRejected);
	FHarvestState G = Fresh(R); G.bGone = true; OK(ApplyHarvest(R, G, 20, 5, 1, 0).bRejected); FHarvestState B = Fresh(R); OK(ApplyHarvest(R, B, NAN, 5, 1, 0).bRejected && ApplyHarvest(R, B, -3, 5, 1, 0).bRejected && ApplyHarvest(R, B, 0, 5, 1, 0).bRejected);
	OK(StageOf(100, 100, 4) == 0 && StageOf(70, 100, 4) == 1 && StageOf(1, 100, 4) == 3 && StageOf(0, 100, 4) == 4);
	int32_t Pool = 990; OK(AddToPool(Pool, 20) == 11 && Pool == 999 && AddToPool(Pool, 5) == 5 && AddToPool(Pool, -4) == 0);
}
static void Tool11() {
	FToolRules T; FToolState S; float D = 0;
	OK(ValidateSwing(S, 0, 100, T, D) == ESwing::Ok && D == 20 && S.Combo == 1);
	OK(ValidateSwing(S, 0.2, 100, T, D) == ESwing::TooSoon);   // faster than the swing animation: a macro or a cheat
	OK(ValidateSwing(S, 0.5, 100, T, D) == ESwing::Ok && S.Combo == 2 && ValidateSwing(S, 1.0, 100, T, D) == ESwing::Ok && S.Combo == 3 && Near(D, 30));
	OK(ValidateSwing(S, 1.5, 100, T, D) == ESwing::Ok && S.Combo == 1 && D == 20);
	OK(ValidateSwing(S, 5, 100, T, D) == ESwing::Ok && S.Combo == 1);   // a pause breaks the combo
	OK(ValidateSwing(S, 6, 251, T, D) == ESwing::TooFar && ValidateSwing(S, 6, 250, T, D) == ESwing::Ok && ValidateSwing(S, 7, NAN, T, D) == ESwing::BadInput && ValidateSwing(S, 7, -1, T, D) == ESwing::BadInput);
	FToolSkin A{1, 0}, B{99, 0}; OK(ToolDamageFor(A, T) == ToolDamageFor(B, T));   // cosmetics never change the numbers
	int ok = 0; FToolState C; for (int i = 0; i < 1000; ++i) ok += ValidateSwing(C, i * 0.01, 100, T, D) == ESwing::Ok; OK(ok <= 1000 * 0.01 / 0.42 + 2);   // a swing-spam client gets at most one swing per interval
}
static void Foliage11() {
	const uint64_t Id = FoliageId(-3, 12, 40001); OK(FoliageCellX(Id) == -3 && FoliageCellY(Id) == 12 && FoliageIndex(Id) == 40001);
	std::set<uint64_t> Seen; for (int x = -50; x < 50; ++x) for (int y = -50; y < 50; ++y) for (uint32_t i = 0; i < 20; ++i) Seen.insert(FoliageId(x, y, i)); OK(Seen.size() == 100u * 100u * 20u);   // stable and unique
	FFoliageCell C(1000); OK(C.SetStage(5, 2) && C.StageOfInstance(5) == 2 && C.Remove(9) && !C.Remove(9) && !C.SetStage(9, 1) && C.IsRemoved(9) && !C.IsRemoved(10) && !C.SetStage(5000, 1) && C.NumRemoved() == 1);
	std::mt19937 G(11); for (int i = 0; i < 400; ++i) { const uint32_t I = G() % 1000; if (G() % 3 == 0) C.Remove(I); else C.SetStage(I, 1 + G() % 3); }
	const auto Bytes = C.Snapshot(); FFoliageCell Late; OK(FFoliageCell::Restore(Bytes, Late) && Late.Num() == 1000 && Late.NumRemoved() == C.NumRemoved());
	bool Same = true; for (uint32_t I = 0; I < 1000; ++I) Same &= Late.IsRemoved(I) == C.IsRemoved(I) && Late.StageOfInstance(I) == C.StageOfInstance(I); OK(Same);
	OK(Bytes.size() < 8 + 5 * 400 + 8 * 16 + 1); std::printf("  foliage cell of 1000 instances, 400 changes: snapshot %zu bytes\n", Bytes.size());
	auto Bad = Bytes; Bad.pop_back(); FFoliageCell X; OK(!FFoliageCell::Restore(Bad, X) && !FFoliageCell::Restore({}, X)); Bad = Bytes; Bad[0] = 255; Bad[3] = 255; OK(!FFoliageCell::Restore(Bad, X));
	FRemovalBuffer Buf; for (int i = 0; i < 1000; ++i) Buf.Push(i % 600); OK(Buf.Num() == 600 && Buf.Flush(256).size() == 256 && Buf.Num() == 344);
	FEffectBudget E; int started = 0; for (int i = 0; i < 100; ++i) started += E.TryStart(); OK(started == 24); E.End(); OK(E.TryStart() && !E.TryStart());
	// a whole forest felled at once: 5000 trees across 200 cells, nothing grows with the number of clients
	std::map<int, FFoliageCell> Cells; for (int c = 0; c < 200; ++c) Cells.emplace(c, FFoliageCell(500)); size_t Total = 0; for (int i = 0; i < 5000; ++i) Cells[i % 200].Remove(G() % 500); for (auto& [c, Cell] : Cells) Total += Cell.Snapshot().size(); OK(Total < 200 * 700); std::printf("  5000 removals over 200 cells: %zu bytes for a late joiner\n", Total);
}
static void Phase11() { Harvest11(); Tool11(); Foliage11(); }
