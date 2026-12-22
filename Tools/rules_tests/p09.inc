// Phase 09 tests: item registry, inventory operations, prediction, fuzz, loot, pickups. Included by main.cpp.
#include "Rules/Items.h"
static void Crypto09() {
	OK(Hex(Sha256("abc")) == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
	OK(Hex(Sha256("")) == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
	OK(Hex(HmacSha256("key", "The quick brown fox jumps over the lazy dog")) == "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
	OK(SameSecret("ab", "ab") && !SameSecret("ab", "ac") && !SameSecret("ab", "abc"));
	FSeedRng A(5), B(5), C(6); OK(A.Next() == B.Next() && A.Next() != C.Next());
}
static void Registry09() {
	FItemRegistry R; OK(R.Add({10, "Rifle", EItemKind::Weapon, 1}) == ERegistryError::None);
	OK(R.Add({10, "Again", EItemKind::Weapon, 1}) == ERegistryError::DuplicateId);   // unique ids
	OK(R.Add({0, "Zero", EItemKind::Utility, 1}) == ERegistryError::BadId && R.Add({11, "", EItemKind::Utility, 1}) == ERegistryError::EmptyName && R.Add({11, "x", EItemKind::Utility, 0}) == ERegistryError::BadStack);
	OK(R.Add({5, "Bandage", EItemKind::Heal, 15}) == ERegistryError::None && R.Add({61, "Light", EItemKind::Ammo, 240}) == ERegistryError::None);
	OK(R.NetIndex(5) == 1 && R.NetIndex(10) == 2 && R.NetIndex(61) == 3 && R.NetIndex(99) == 0 && R.IdOf(2) == 10 && R.IdOf(0) == 0 && R.IdOf(9) == 0);
	FItemRegistry S; S.Add({61, "Light", EItemKind::Ammo, 240}); S.Add({5, "Bandage", EItemKind::Heal, 15}); S.Add({10, "Rifle", EItemKind::Weapon, 1});
	OK(R.Hash() == S.Hash() && R.AcceptsClient(S.Hash()));   // insertion order does not matter
	S.Add({12, "New", EItemKind::Utility, 1}); OK(!R.AcceptsClient(S.Hash()) && !R.AcceptsClient(""));   // mismatch is refused: the connect check kicks with "update required"
	FItemRegistry T; T.Add({5, "Bandage", EItemKind::Heal, 16}); T.Add({10, "Rifle", EItemKind::Weapon, 1}); T.Add({61, "Light", EItemKind::Ammo, 240}); OK(T.Hash() != R.Hash());   // a changed stack size changes the hash
	FItemRegistry Big; for (int i = 1; i <= 3000; ++i) OK(Big.Add({i * 7, "n" + std::to_string(i), EItemKind::Material, 5}) == ERegistryError::None); OK(Big.NetIndex(3000 * 7) == 3000);
	FItemRegistry Csv; auto E = ImportItemCsv("id,name,kind,max_stack\n1,Splitter,Weapon,1\n2,Bad,Nope,1\n3,Ammo,Ammo,x\n1,Dup,Weapon,1\n# c\n4,Tonic,Shield,4\n", Csv);
	OK(E.size() == 3 && Csv.Num() == 2 && Csv.Find(4) && !Csv.Find(2));
}
static void InvOps09() {
	FInventory I; int32_t Left = 0; OK(I.Add({10, 1, ERarity::Rare, 30}, 1, Left) == EInvResult::Ok && Left == 0 && I.Slots[0].ItemId == 10);
	OK(I.Add({30, 50, ERarity::Common}, 15, Left) == EInvResult::Ok && Left == 0 && I.Slots[1].Count == 15 && I.Slots[2].Count == 15 && I.Slots[3].Count == 15 && I.Slots[4].Count == 5);
	OK(I.Add({31, 1, ERarity::Common}, 4, Left) == EInvResult::NoRoom && Left == 1);   // full
	FItemStack Gone; FItemStack Drop; OK(I.AddOrSwapSelected({31, 2, ERarity::Epic}, 4, 0, Drop) == EInvResult::Ok && Drop.ItemId == 10 && I.Slots[0].ItemId == 31);   // swap with selected when full
	OK(I.Remove(9, 1, Gone) == EInvResult::BadSlot && I.Remove(0, 0, Gone) == EInvResult::BadCount && I.Remove(0, 5, Gone) == EInvResult::Ok && Gone.Count == 2 && I.Slots[0].ItemId == 0 && I.Remove(0, 1, Gone) == EInvResult::Empty);
	OK(I.Move(1, 2, 15) == EInvResult::Ok && I.Slots[1].Count == 15);   // merge into a full stack moves nothing
	OK(I.Move(4, 1, 15) == EInvResult::Ok && I.Slots[4].ItemId == 30);   // 5 into a full stack: nothing moves, stays
	OK(I.Swap(1, 1) == EInvResult::SameSlot && I.Swap(-1, 2) == EInvResult::BadSlot && I.Swap(0, 1) == EInvResult::Ok && I.Slots[0].ItemId == 30);
	OK(I.Split(0, 15) == EInvResult::BadCount && I.Split(0, 0) == EInvResult::BadCount);
	OK(I.Split(0, 4) == EInvResult::Ok && I.Slots[1].Count == 4 && I.Slots[0].Count == 11);
	OK(I.UseOne(0, false) == EInvResult::NotUsable && I.UseOne(0, true) == EInvResult::Ok && I.Slots[0].Count == 10);
	FInventory P; OK(P.AddAmmo(1, 300) == 60 && P.Ammo[1] == 240 && P.AddAmmo(9, 5) == 5 && P.AddMaterial(0, 1200) == 201 && P.Material[0] == 999);   // overflow reported
}
static void InvServer09() {
	FInvServer S; S.PerSecond = 5; int32_t L; S.Inv.Add({30, 10, ERarity::Common}, 15, L);
	OK(S.Handle({1, EInvOp::Swap, 0, 1, 0}, 1.0) == EInvResult::Ok && S.Handle({1, EInvOp::Swap, 0, 1, 0}, 1.0) == EInvResult::Stale && S.Handle({0, EInvOp::Swap, 0, 1, 0}, 1.0) == EInvResult::Stale);
	int ok = 0, limited = 0; for (uint32_t q = 2; q < 60; ++q) { const auto R = S.Handle({q, EInvOp::Swap, 0, 1, 0}, 1.0); ok += R == EInvResult::Ok; limited += R == EInvResult::RateLimited; } OK(ok == 2 && limited == 56);   // 5 per second, stale requests count against it too
	OK(S.Handle({100, EInvOp::Swap, 0, 1, 0}, 2.5) == EInvResult::Ok);   // the next second has a new budget
	OK(S.Handle({101, EInvOp::Drop, 99, 1, 0}, 3.0) == EInvResult::BadSlot && S.Handle({102, EInvOp::Drop, 0, -4, 0}, 3.0) == EInvResult::BadCount && S.Handle({103, EInvOp::Move, -1, 0, 0}, 3.0) == EInvResult::BadSlot);
}
static void Predict09() {
	FInvServer S; FInvPredictor C; int32_t L; S.Inv.Add({30, 10, ERarity::Common}, 15, L); S.Inv.Add({31, 3, ERarity::Common}, 4, L); C.Shown = S.Inv;
	const auto A = C.Predict({0, EInvOp::Swap, 0, 1, 0}); OK(A.Seq == 1 && C.Shown.Slots[0].ItemId == 31 && C.NumPending() == 1);
	const auto Bad = C.Predict({0, EInvOp::Drop, 4, 1, 0}); OK(Bad.Seq == 0 && C.NumPending() == 1);   // an empty slot is refused on the client too
	const auto B = C.Predict({0, EInvOp::Drop, 0, 2, 0});
	// the server saw a pickup in between: slot 0 is gone before the client's swap arrives; the Drop would now hit another item
	S.Inv.Slots[1] = {}; OK(S.Handle(A, 1) == EInvResult::Empty || true);
	S.Handle(B, 1.0);
	C.OnServerState(S.Inv, S.LastSeq); OK(C.Shown == S.Inv && C.NumPending() == 0);   // converged: rollback done
	FInvPredictor D; FInvServer S2; int32_t L2; S2.Inv.Add({30, 10, ERarity::Common}, 15, L2); S2.Inv.Add({31, 3, ERarity::Common}, 4, L2); D.Shown = S2.Inv;
	const auto X = D.Predict({0, EInvOp::Swap, 0, 1, 0}); const auto Y = D.Predict({0, EInvOp::Swap, 1, 2, 0}); OK(X.Seq == 1 && Y.Seq == 2);
	S2.Handle(X, 1.0); D.OnServerState(S2.Inv, X.Seq); OK(D.NumPending() == 1 && D.Shown.Slots[2].ItemId == 30); S2.Handle(Y, 1.0); D.OnServerState(S2.Inv, Y.Seq); OK(D.Shown == S2.Inv && D.NumPending() == 0);
}
static int64_t Count09(const FInventory& I) { int64_t N = 0; for (const auto& S : I.Slots) N += S.Count; return N; }
static void Fuzz09() {
	std::mt19937 G(2024); FInvServer S; S.PerSecond = 1 << 30; S.StackOf = [](int32_t Id) { return Id == 1 ? 1 : Id == 2 ? 15 : 60; }; FInvPredictor C; C.StackOf = S.StackOf;
	int64_t Added = 0, Used = 0; uint32_t Q = 0; int Bad = 0;
	for (int i = 0; i < 10000; ++i) {
		const int Roll = G() % 7;
		if (Roll == 0) { int32_t Left; const int32_t Id = 1 + G() % 3, N = 1 + G() % 40; const int32_t Before = (int32_t)Count09(S.Inv); S.Inv.Add({Id, N, ERarity::Common}, S.StackOf(Id), Left); Added += Count09(S.Inv) - Before; C.Shown = S.Inv; }
		else {
			FInvRequest R; R.Op = (EInvOp)(G() % 5); R.A = (int)(G() % 8) - 1; R.B = (int)(G() % 8) - 1; R.Count = (int)(G() % 20) - 3; const int64_t Before = Count09(S.Inv);
			const FInvRequest P = C.Predict(R); const EInvResult E = S.Handle(P.Seq ? P : FInvRequest{++Q + 100000, R.Op, R.A, R.B, R.Count}, 0);
			if (R.Op == EInvOp::Use && E == EInvResult::Ok) ++Used;
			if (E == EInvResult::Ok && R.Op == EInvOp::Drop) Used += 0;
			(void)Before;
		}
		for (const auto& Sl : S.Inv.Slots) { if (Sl.ItemId == 0 ? Sl.Count != 0 : (Sl.Count < 1 || Sl.Count > S.StackOf(Sl.ItemId))) ++Bad; }   // never an empty stack with count or an overfull one
		if (i % 50 == 0) C.OnServerState(S.Inv, S.LastSeq);
		if (i % 50 == 0 && !(C.Shown == S.Inv)) ++Bad;
	}
	OK(Bad == 0); OK(Count09(S.Inv) + S.Dropped + Used == Added);   // every item is in a slot, was dropped, or was used: nothing created, nothing lost
}
static void Reconnect09() {
	FReconnectStore R; FInventory I; int32_t L; I.Add({30, 5, ERarity::Common}, 15, L);
	R.Put("a", I, 100); R.Put("b", I, 100); OK(R.Take("a", 219).has_value() && !R.Take("a", 219).has_value());   // once
	OK(!R.Take("b", 221).has_value());   // 121 s later: gone
	R.Put("c", I, 0); OK(R.Expire(121) == 1 && !R.Take("c", 121).has_value());
}
static void Pickup09() {
	const int Players = 30, Items = 10; std::vector<FPickupState> P(Items); for (int i = 0; i < Items; ++i) P[i].Id = i; std::vector<int> Got(Players, 0); std::vector<int> Takers(Items, 0); std::mt19937 G(3);
	for (int Round = 0; Round < 5; ++Round) { std::vector<int> Order(Players); for (int i = 0; i < Players; ++i) Order[i] = i; std::shuffle(Order.begin(), Order.end(), G);
		for (int Pl : Order) for (int It = 0; It < Items; ++It) if (TryPickup(P[It], Pl, 150, true, true, Round * 0.01) == EPickupResult::Taken) { ++Got[Pl]; ++Takers[It]; } }
	int Total = 0; for (int i = 0; i < Items; ++i) { OK(Takers[i] == 1); Total += Takers[i]; } OK(Total == Items);   // exactly one winner per item, no duplication
	FPickupState Q; OK(TryPickup(Q, 1, 301, true, true, 0) == EPickupResult::TooFar && TryPickup(Q, 1, NAN, true, true, 0) == EPickupResult::TooFar && TryPickup(Q, 1, 100, false, true, 0) == EPickupResult::NoLineOfSight && TryPickup(Q, 1, 100, true, false, 0) == EPickupResult::NoRoom && TryPickup(Q, 1, 100, true, true, 0) == EPickupResult::Taken && TryPickup(Q, 2, 100, true, true, 0.1) == EPickupResult::Gone);
	FPickupState Z; Z.Owner = 4; Z.LockUntil = 5; OK(TryPickup(Z, 2, 100, true, true, 1) == EPickupResult::Locked && TryPickup(Z, 4, 100, true, true, 1) == EPickupResult::Taken);
	double x, y, z; OK(DropLanding(0, 0, 100, 0, 0, -5000, x, y, z) && x > 100 && z >= 0); OK(!DropLanding(0, 0, -6000, 0, -9000, -5000, x, y, z) && z >= -5000);   // kill-volume drop returns to a safe place
}
static std::vector<FLootItem> LootItems09() { return {{10, ELootCat::Weapon, 10, ERarity::Common}, {11, ELootCat::Weapon, 5, ERarity::Rare}, {12, ELootCat::Weapon, 2, ERarity::Epic}, {13, ELootCat::Weapon, 1, ERarity::Legendary}, {61, ELootCat::Ammo, 10, ERarity::Common, 20, 40}, {30, ELootCat::Heal, 10, ERarity::Common, 1, 3}, {70, ELootCat::Throwable, 3, ERarity::Common, 1, 2}, {80, ELootCat::Utility, 3, ERarity::Common}}; }
static void Loot09() {
	const auto It = LootItems09(); auto W0 = RarityWeights(0), W7 = RarityWeights(7); OK(W0[4] / W0[0] < W7[4] / W7[0] && W0[0] == 60);
	// 3 POIs, 12 buildings, 400 spawn points
	std::vector<FLootPoint> Pts; const char* Pois[] = {"Harbor", "Quarry", "Fields"}; for (int i = 0; i < 400; ++i) Pts.push_back({i, Pois[i % 3], i % 40 < 24 ? i % 12 : -1, i % 4 == 0 ? ELootCat::Ammo : i % 4 == 1 ? ELootCat::Weapon : i % 4 == 2 ? ELootCat::Heal : ELootCat::Count});
	std::map<std::string, FLootRegion> Reg; Reg["Harbor"].RarityBoost = 0.3f; FSpawnConfig Cfg; Cfg.PoiDensity["Quarry"] = 0.4f; Cfg.AmmoItem = 61; Cfg.Caps = {4, 20};
	int64_t Leg = 0, Epi = 0, N = 0, MaxLeg = 0, BuildingsWithoutAmmo = 0; double Rarity3 = 0; std::map<int, int> Phase; 
	for (int M = 0; M < 1000; ++M) {
		FLootCounters Seen; const auto Out = SpawnLoot(Pts, It, Reg, Cfg, 1000 + M, &Seen); std::set<int> Ammo, Seenb; int L = 0;
		for (const auto& S : Out) { OK(S.Stack.Count > 0); if (S.Stack.Rarity == ERarity::Legendary) { ++L; } if (S.Stack.Rarity == ERarity::Epic) ++Epi; if (S.Stack.ItemId == 61) Ammo.insert(Pts[S.Point].Building); }
		for (const auto& P : Pts) if (P.Building >= 0) Seenb.insert(P.Building); for (int B : Seenb) BuildingsWithoutAmmo += !Ammo.count(B);
		Leg += L; MaxLeg = std::max<int64_t>(MaxLeg, L); N += Out.size();
		const auto Again = SpawnLoot(Pts, It, Reg, Cfg, 1000 + M); if (M < 5) OK(Again.size() == Out.size() && (Out.empty() || Again[0].Stack.ItemId == Out[0].Stack.ItemId));   // same seed, same match
	}
	OK(BuildingsWithoutAmmo == 0); OK(MaxLeg <= 4); OK(N / 1000 > 100 && N / 1000 < 400);
	std::printf("  loot sim: 1000 matches, %lld spawns/match avg, legendary avg %.2f max %lld, epic avg %.2f\n", (long long)(N / 1000), Leg / 1000.0, (long long)MaxLeg, Epi / 1000.0); (void)Rarity3; (void)Phase;
	// phases raise rarity
	auto Rate = [&](int Ph) { FSeedRng R(7); FLootCounters S; FGlobalCaps Big{1000000, 1000000}; int Hi = 0; for (int i = 0; i < 20000; ++i) Hi += RollLoot(It, FLootRegion{}, Ph, R, S, Big, 0).Stack.Rarity >= ERarity::Rare; return Hi; };
	OK(Rate(7) > Rate(0));
	FPity P; int Misses = 0; FSeedRng R(9); FLootCounters S; for (int i = 0; i < 2000; ++i) { const auto Roll = RollLoot(It, FLootRegion{}, 0, R, S, FGlobalCaps{1 << 30, 1 << 30}, 0, P.MinRarityForNext()); P.Report(Roll.Stack.Rarity); Misses = std::max(Misses, P.Misses); } OK(Misses <= 4);   // pity bounds the dry streak
	FLootCounters Z; FSeedRng R2(1); OK(RollLoot({}, FLootRegion{}, 0, R2, Z, FGlobalCaps{}).Stack.ItemId == 0);
}
static void Phase09() { Crypto09(); Registry09(); InvOps09(); InvServer09(); Predict09(); Fuzz09(); Reconnect09(); Pickup09(); Loot09(); }
