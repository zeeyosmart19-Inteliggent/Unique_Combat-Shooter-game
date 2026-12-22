// Phase 10 tests. Included by main.cpp.
#include "Rules/Health.h"
static FExecutionInput In10(float Base = 20) { FExecutionInput I; I.Base = Base; return I; }
static void Execute10() {
	struct C { const char* Name; FExecutionInput I; float Health, Shield; bool Elim, Broke, Block; };
	std::vector<C> T; auto Add = [&](const char* N, FExecutionInput I, float H, float S, bool E, bool B, bool Bl) { T.push_back({N, I, H, S, E, B, Bl}); };
	auto W = [&](auto F) { FExecutionInput X = In10(); F(X); return X; };
	Add("body vs health", In10(20), 80, 0, false, false, false);
	Add("head x2", W([](auto& X) { X.Region = EBodyRegion::Head; }), 60, 0, false, false, false);
	Add("limb x0.75", W([](auto& X) { X.Region = EBodyRegion::Limb; }), 85, 0, false, false, false);
	Add("shield first", W([](auto& X) { X.Shield = 50; }), 100, 30, false, false, false);
	Add("shield breaks", W([](auto& X) { X.Shield = 10; }), 90, 0, false, true, false);
	Add("shield exact", W([](auto& X) { X.Shield = 20; }), 100, 0, false, true, false);
	Add("bypass shield", W([](auto& X) { X.Shield = 50; X.bBypassShield = true; }), 80, 50, false, false, false);
	Add("storm bypasses", W([](auto& X) { X.Shield = 50; X.Kind = EDamageKind::Storm; }), 80, 50, false, false, false);
	Add("fall bypasses", W([](auto& X) { X.Shield = 50; X.Kind = EDamageKind::Fall; }), 80, 50, false, false, false);
	Add("explosion ignores bone", W([](auto& X) { X.Kind = EDamageKind::Explosion; X.Region = EBodyRegion::Head; }), 80, 0, false, false, false);
	Add("melee ignores bone", W([](auto& X) { X.Kind = EDamageKind::Melee; X.Region = EBodyRegion::Head; }), 80, 0, false, false, false);
	Add("vehicle", W([](auto& X) { X.Kind = EDamageKind::Vehicle; }), 80, 0, false, false, false);
	Add("invulnerable", W([](auto& X) { X.TargetTags = TagInvulnerable; }), 100, 0, false, false, true);
	Add("spawn protected", W([](auto& X) { X.TargetTags = TagSpawnProtected; }), 100, 0, false, false, true);
	Add("already eliminated", W([](auto& X) { X.TargetTags = TagEliminated; }), 100, 0, false, false, true);
	Add("zero damage", In10(0), 100, 0, false, false, true);
	Add("negative damage", In10(-5), 100, 0, false, false, true);
	Add("nan damage", In10(NAN), 100, 0, false, false, true);
	Add("inf damage", In10(INFINITY), 100, 0, false, false, true);
	Add("teammate bullet", W([](auto& X) { X.bTeammate = true; }), 100, 0, false, false, true);
	Add("lethal", W([](auto& X) { X.Base = 150; }), 0, 0, true, false, false);
	Add("lethal through shield", W([](auto& X) { X.Base = 120; X.Shield = 50; }), 30, 0, false, true, false);
	Add("lethal exactly", W([](auto& X) { X.Base = 100; }), 0, 0, true, false, false);
	Add("headshot kills", W([](auto& X) { X.Base = 60; X.Region = EBodyRegion::Head; }), 0, 0, true, false, false);
	Add("downed tag still hit", W([](auto& X) { X.TargetTags = TagDowned; }), 80, 0, false, false, false);
	Add("using item still hit", W([](auto& X) { X.TargetTags = TagUsingItem; }), 80, 0, false, false, false);
	Add("rare +2.5% x2 bone", W([](auto& X) { X.Base = 40; X.Rarity = ERarity::Uncommon; X.Region = EBodyRegion::Head; }), 100 - 82, 0, false, false, false);
	Add("distance falloff mid", W([](auto& X) { X.Base = 40; X.FalloffStartCm = 1000; X.FalloffEndCm = 3000; X.FalloffMin = 0.5f; X.DistanceCm = 2000; }), 70, 0, false, false, false);
	Add("distance falloff far", W([](auto& X) { X.Base = 40; X.FalloffStartCm = 1000; X.FalloffEndCm = 3000; X.FalloffMin = 0.5f; X.DistanceCm = 9000; }), 80, 0, false, false, false);
	Add("distance inside start", W([](auto& X) { X.Base = 40; X.FalloffStartCm = 1000; X.FalloffEndCm = 3000; X.FalloffMin = 0.5f; X.DistanceCm = 500; }), 60, 0, false, false, false);
	Add("legendary 10%", W([](auto& X) { X.Base = 100; X.Rarity = ERarity::Legendary; }), 0, 0, true, false, false);
	Add("self explosion allowed", W([](auto& X) { X.Kind = EDamageKind::Explosion; X.bTeammate = true; }), 80, 0, false, false, false);
	Add("low health ends", W([](auto& X) { X.Health = 10; }), 0, 0, true, false, false);
	int n = 0; for (auto& c : T) { FExecutionInput X = c.I; if (std::string(c.Name) == "low health ends") X.Health = 10;
		const FHitReport R = Execute(X); ++n;
		const bool Good = Near(R.NewHealth, c.Health, 0.6) && Near(R.NewShield, c.Shield, 0.6) && R.bEliminated == c.Elim && R.bShieldBroke == c.Broke && R.bBlocked == c.Block;
		if (!Good) std::printf("  execution case failed: %s (health %.2f shield %.2f)\n", c.Name, R.NewHealth, R.NewShield); OK(Good); }
	OK(n >= 30);
	FExecutionInput H = In10(); H.Region = EBodyRegion::Head; OK(Execute(H).bHeadshot); H.Kind = EDamageKind::Explosion; OK(!Execute(H).bHeadshot);
	OK(RarityMultiplier(ERarity::Legendary) <= 1.1f + 1e-6f);
	OK(IndicatorSector(0, 1, 0) == 0 && IndicatorSector(0, 0, 1) == 2 && IndicatorSector(0, -1, 0) == 4 && IndicatorSector(0, 0, -1) == 6 && IndicatorSector(90, 0, 1) == 0 && IndicatorSector(0, 1, 1) == 1 && IndicatorSector(0, 1, -1) == 7 && IndicatorSector(0, 0, 0) == 0 && IndicatorSector(370, 1, 0) == 7 - 7 + 7 - 7 + IndicatorSector(10, 1, 0));
	for (int Yaw = -720; Yaw <= 720; Yaw += 7) for (int d = 0; d < 360; d += 5) { const int s = IndicatorSector(Yaw, std::cos(d * 0.0174533), std::sin(d * 0.0174533)); OK(s >= 0 && s < 8); }
	OK(Near(LowHealthIntensity(50, false), 0) && Near(LowHealthIntensity(10, false), 1) && Near(LowHealthIntensity(10, true), 0.5) && Near(LowHealthIntensity(22.5f, false), 0.5));
}
static void Consume10() {
	FUseState U; float H = 40, S = 0; OK(BeginUse(U, 90, H, S, 0, 0) == EUseResult::Started && BeginUse(U, 90, H, S, 0, 0.1) == EUseResult::AlreadyUsing);
	OK(FinishUse(U, H, S, 3.0) == EUseResult::NotActive && Near(H, 40) && FinishUse(U, H, S, 4.0) == EUseResult::Done && Near(H, 55));
	FUseState V; H = 70; BeginUse(V, 90, H, S, 0, 0); FinishUse(V, H, S, 4); OK(Near(H, 75));   // bandage caps at 75
	H = 75; OK(BeginUse(V, 90, H, S, 0, 10) == EUseResult::AtCap);
	FUseState K; H = 10; OK(BeginUse(K, 91, H, S, 0, 0) == EUseResult::Started && CancelUse(K) == EUseResult::Cancelled && Near(H, 10) && CancelUse(K) == EUseResult::NotActive && FinishUse(K, H, S, 99) == EUseResult::NotActive);   // interrupted: nothing applied, item stays spent (the caller already took it)
	FUseState D; OK(BeginUse(D, 91, 10, 0, TagDowned, 0) == EUseResult::Downed && BeginUse(D, 9999, 10, 0, 0, 0) == EUseResult::NoSuchItem);
	FUseState Sh; S = 90; BeginUse(Sh, 92, 100, S, 0, 0); FinishUse(Sh, H, S, 3); OK(Near(S, 90)); S = 20; FUseState Sh2; BeginUse(Sh2, 92, 100, S, 0, 0); FinishUse(Sh2, H, S, 3); OK(Near(S, 45));
	FUseState T; H = 50; S = 0; OK(BeginUse(T, 95, H, S, 0, 0) == EUseResult::Started && FinishUse(T, H, S, 2.5) == EUseResult::Done); float Got = 0; for (double t = 3.5; t < 20; t += 1) Got += TickHot(T, H, 100, t); OK(Near(Got, 40, 0.01) && Near(H, 90, 0.01));   // heal over time: 40 in 8 s
	FUseState T2; H = 95; BeginUse(T2, 95, H, S, 0, 0); FinishUse(T2, H, S, 2.5); for (double t = 3.5; t < 20; t += 1) TickHot(T2, H, 100, t); OK(Near(H, 100));
}
static void Downed10() {
	FDownedRules R; FLifeState P; OK(OnLethal(P, true, R) == ELife::Downed && Near(P.Health, 100)); for (int i = 0; i < 300; ++i) TickBleed(P, 0.1, R); OK(P.Life == ELife::Downed && Near(P.Health, 50, 0.5));
	for (int i = 0; i < 301; ++i) TickBleed(P, 0.1, R); OK(P.Life == ELife::Eliminated);   // 60 s of bleeding
	FLifeState S; OK(OnLethal(S, false) == ELife::Eliminated);   // solo: no downed state
	FLifeState Q; OnLethal(Q, true); bool Up = false; for (int i = 0; i < 49; ++i) Up |= TickRevive(Q, 7, 100, true, true, 0.1); OK(!Up && Q.Life == ELife::Downed && Q.ReviveProgress > 4);
	Up = TickRevive(Q, 7, 100, true, true, 0.2); OK(Up && Q.Life == ELife::Alive && Near(Q.Health, 30));
	FLifeState W; OnLethal(W, true); TickRevive(W, 1, 100, true, true, 3); TickRevive(W, 1, 300, true, true, 0.1); OK(W.ReviveProgress == 0 && W.Reviver == -1);   // out of range resets
	TickRevive(W, 1, 100, true, true, 1); OK(!TickRevive(W, 2, 100, true, true, 10) && W.Reviver == 1);   // one reviver at a time
	TickRevive(W, 1, 100, false, true, 0.1); OK(W.ReviveProgress == 0); OK(!TickRevive(W, 1, 100, true, false, 10) && W.Life == ELife::Downed);   // a dead reviver cannot revive
	FLifeState F; OnLethal(F, true); OK(Finish(F) && F.Life == ELife::Eliminated && !Finish(F));
	OK(TeamWiped({ELife::Downed, ELife::Eliminated}) && !TeamWiped({ELife::Alive, ELife::Eliminated}) && TeamWiped({}));
	FLifeState T; T.Life = ELife::Eliminated; OK(MayRespawn(T, true, true) && !MayRespawn(T, false, true) && !MayRespawn(T, true, false));
}
static void Credit10() {
	std::vector<FDamageEvent> L = {{1, 20, 90}, {1, 15, 95}, {2, 29, 96}, {3, 80, 50}, {9, 100, 97}};
	auto A = Assists(L, 9, 100); OK(A.size() == 1 && A[0] == 1);   // 3 is too old, 2 is below 30, the killer is excluded
	OK(Assists(L, 9, 105).empty() && Assists({}, 1, 0).empty());
	OK(EnvironmentCredit(L, 100) == 9 && EnvironmentCredit(L, 200) == -1);
	const auto F = MakeFeed(5, 6, 12, true, 12000, false); OK(F.bHeadshot && F.bLongRange && F.Killer == 5); OK(MakeFeed(5, 6, 0, false, 0, true).Killer == -1 && !MakeFeed(5, 6, 0, false, 9000, false).bLongRange);
	FBoostWatch B; OK(!B.Record(1, 2, 0) && !B.Record(1, 2, 10) && B.Record(1, 2, 20) && !B.Record(3, 4, 0) && !B.Record(1, 2, 5000));
}
static void Phase10() { Execute10(); Consume10(); Downed10(); Credit10(); }
