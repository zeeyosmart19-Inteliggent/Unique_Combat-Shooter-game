// Run: sh Tools/rules_tests/run.sh   (no Unreal needed)
#include "Rules/Damage.h"
#include "Rules/Weapon.h"
#include "Rules/WeaponTable.h"
#include "Rules/Explosive.h"
#include "Rules/Melee.h"
#include "Rules/LagComp.h"
#include "Rules/Inventory.h"
#include "Rules/Building.h"
#include "Rules/Match.h"
#include "Rules/Net.h"
#include "Rules/Movement.h"
#include "Rules/Input.h"
#include "Rules/Telemetry.h"
#include "Rules/TelemetrySchema.h"
#include "Rules/DevCommands.h"
#include "Rules/Anim.h"
#include "Rules/Appearance.h"
#include "Rules/Camera.h"
#include "Rules/Interact.h"
#include "Rules/Layout.h"
#include "Rules/Map.h"
#include "Rules/Scatter.h"
#include "Rules/Sky.h"
#include "Rules/Vehicle.h"
#include "Rules/Traversal.h"
#include "Rules/Spectate.h"
#include <cstdio>
#include <deque>
#include <map>
#include <random>
#include <set>
using namespace UCRules;
static int Fails = 0, Checks = 0;
#define OK(c) do { ++Checks; if (!(c)) { ++Fails; std::printf("FAIL line %d: %s\n", __LINE__, #c); } } while (0)
static bool Near(double a, double b, double e = 1e-3) { return std::fabs(a - b) <= e; }

static void Damage() {
	FVitals V; V.Shield = 50; auto O = ApplyDamage(V, 70, false);
	OK(Near(O.ToShield, 50)); OK(Near(O.ToHealth, 20)); OK(O.bShieldBroke); OK(!O.bEliminated); OK(Near(V.Health, 80));
	V.Shield = 50; ApplyDamage(V, 10, true); OK(Near(V.Shield, 50)); OK(Near(V.Health, 70));
	ApplyDamage(V, -50, false); ApplyDamage(V, NAN, false); OK(Near(V.Health, 70));
	OK(Near(HealHealth(V, 100, 75), 5)); OK(Near(HealHealth(V, 10, 50), 0)); OK(Near(V.Health, 75));
	O = ApplyDamage(V, 9999, true); OK(O.bEliminated); OK(Near(V.Health, 0));
	OK(!ApplyDamage(V, 10, true).bEliminated); OK(Near(HealHealth(V, 50, 100), 0)); OK(Near(AddShield(V, 50, 100), 0));
}
static void Weapon() {
	FWeaponStats S; FWeaponState W; W.Ammo = 30;
	OK(Near(DamageAtDistance(S, 0, false), 30)); OK(Near(DamageAtDistance(S, 99999, false), 15)); OK(Near(DamageAtDistance(S, 10000, false), 22.5)); OK(Near(DamageAtDistance(S, 0, true), 52.5));
	OK(TryFire(S, W, 1.0) == EFireResult::Fired); OK(TryFire(S, W, 1.05) == EFireResult::TooSoon);
	for (double Tol : {0.03, 0.12}) { W = {}; W.Ammo = 100000; int Shots = 0; for (int i = 0; i < 60000; ++i) Shots += TryFire(S, W, i * 0.001, Tol) == EFireResult::Fired; OK(Shots >= 359 && Shots <= 362); }   // 1000 requests a second cannot beat 360 RPM
	// 600 RPM held for 60 seconds gives 600 shots at any frame rate, and the server accepts every one, late or bunched up.
	S.RoundsPerMinute = 600;
	for (double Fps : {15., 20., 30., 60., 144., 240.}) { FWeaponState C, V; C.Ammo = V.Ammo = 100000; FTrigger T; T.Press(S); int Sent = 0, Taken = 0; double Last = -1; for (int i = 0; i < 60 * Fps; ++i) { const double Now = 1 + i / Fps; T.Step(S, C, Now, 1 / Fps, [&](double At, const FWeaponState&) { OK(At > Last && At <= Now); Last = At; ++Sent; Taken += TryFire(S, V, Now + .04 + .01 * (i % 3), 0.12) == EFireResult::Fired; }); } OK(std::abs(Sent - 600) <= 1); OK(Sent == Taken); }
	// Semi: one press, one shot. Burst: exactly three, then the pause.
	S.Mode = EFireMode::Semi; { FWeaponState C; C.Ammo = 99; FTrigger T; T.Press(S); int N = 0; for (int i = 0; i < 100; ++i) T.Step(S, C, i / 60., 1 / 60., [&](double, const FWeaponState&) { ++N; }); OK(N == 1); }
	S.Mode = EFireMode::Burst; S.BurstPause = .3f; { FWeaponState C; C.Ammo = 99; FTrigger T; int N = 0; for (int i = 0; i < 600; ++i) { if (i % 2 == 0) T.Press(S); else T.Release(S); T.Step(S, C, i / 60., 1 / 60., [&](double, const FWeaponState&) { ++N; }); } OK(N >= 48 && N <= 52); }   // 3 shots per 0.6 s, however fast the button is pressed
	S = {}; W = {}; W.Ammo = 100; for (int i = 0; i < 20; ++i) TryFire(S, W, i * .2); OK(W.BloomDeg <= S.MaxSpreadDeg - S.BaseSpreadDeg + 1e-4); OK(BloomAt(S, W, 3.8) >= BloomAt(S, W, 4.2) && BloomAt(S, W, 10) == 0);
	FAimContext Still, Ads, Run; Ads.Ads = 1; Ads.bCrouched = true; Run.Speed01 = 1; FAimContext Air = Run, Dash = Run; Air.bAirborne = true; Dash.bSprinting = true;
	OK(CurrentSpread(S, W, Ads, 4) < CurrentSpread(S, W, Still, 4) && CurrentSpread(S, W, Still, 4) < CurrentSpread(S, W, Run, 4) && CurrentSpread(S, W, Run, 4) < CurrentSpread(S, W, Dash, 4) && CurrentSpread(S, W, Dash, 4) < CurrentSpread(S, W, Air, 4));
	OK(CurrentSpread(S, FWeaponState(), Ads, 4) < S.BaseSpreadDeg * S.AdsSpreadMultiplier * .6);
	// Client and server with the same seed place every pellet in the same spot; other seeds differ; the cone is filled evenly and never left.
	for (int Pellets : {1, 8, 10}) { int Quarter[4] = {}, In = 0, All = 0; for (uint32_t Seed = 0; Seed < 4000; ++Seed) for (int p = 0; p < Pellets; ++p) { const FSpreadOffset A = SpreadOffset(Seed, p, Pellets, 4), B = SpreadOffset(Seed, p, Pellets, 4); if (A.X != B.X || A.Y != B.Y || std::hypot(A.X, A.Y) > 4.0001) OK(false); ++Quarter[(A.X > 0) + 2 * (A.Y > 0)]; In += std::hypot(A.X, A.Y) < 4 * std::sqrt(.5); ++All; } for (int q : Quarter) OK(std::fabs(q / double(All) - .25) < .02); OK(std::fabs(In / double(All) - .5) < .02); }
	for (uint32_t Seed = 0; Seed < 500; ++Seed) { double X = 0, Y = 0; for (int p = 0; p < 10; ++p) { const FSpreadOffset A = SpreadOffset(Seed, p, 10, 4); X += A.X; Y += A.Y; } OK(std::hypot(X, Y) / 10 < 1.6); }
	// Recoil: no input brings the view back, a player who pulled down is not pulled further, and it does not depend on frame rate.
	for (double Fps : {20., 60., 144.}) { FRecoil R; double V = 0, Top = 0; R.Kick({2, .5}); for (int i = 0; i < Fps * 2; ++i) { V += R.Step(1 / Fps, 0).Up; Top = std::max(Top, V); } OK(std::fabs(V) < .02 && Top > 1.5); FRecoil Q; double P = 0; Q.Kick({2, 0}); for (int i = 0; i < Fps * 2; ++i) { const double Pull = i < Fps / 10 ? -2 / (Fps / 10) : 0; P += Pull + Q.Step(1 / Fps, Pull).Up; } OK(P > -.6 && P < .1); }
	{ const FKick A = RecoilKick(S, 10, 5, 77, 1, false), B = RecoilKick(S, 10, 5, 77, 1, false); OK(A.Up == B.Up && A.Side == B.Side); }
	// Reloading.
	S = {}; W = {}; W.Ammo = 5; int32_t Res = 10; OK(StartReload(S, W, Res, 0)); OK(TryFire(S, W, 1) == EFireResult::Reloading); OK(FinishReload(S, W, Res, 1) == 0); OK(FinishReload(S, W, Res, 2.3) == 10); OK(W.Ammo == 15 && Res == 0);
	OK(!StartReload(S, W, 0, 5)); W.Ammo = 0; OK(TryFire(S, W, 9) == EFireResult::Empty);
	{ FWeaponState A, B; A.Ammo = 0; B.Ammo = 1; OK(ReloadTime(S, B, 0) < ReloadTime(S, A, 0)); OK(ReloadTime(S, A, 4) < ReloadTime(S, A, 0)); }
	{ FWeaponStats P = FindWeapon(12)->Stats; FWeaponState A; A.Ammo = 0; int32_t R = 20; OK(StartReload(P, A, R, 0)); double T = 0; while (A.Ammo < 3) { T += .01; FinishReload(P, A, R, T); } OK(R == 17); OK(TryFire(P, A, T) == EFireResult::Fired && A.ReloadEndTime < 0 && A.Ammo == 2); OK(StartReload(P, A, R, T)); for (int i = 0; i < 2000; ++i) FinishReload(P, A, R, T += .01); OK(A.Ammo == P.MagazineSize && A.Ammo + R + 1 == 20 && A.ReloadEndTime < 0); }
	// Ammunition never appears from nowhere, whatever the order of reloads, shots, switches and repeated packets.
	std::mt19937 G(4); for (int Run2 = 0; Run2 < 300; ++Run2) { const FWeaponRow& D = WeaponTable()[G() % WeaponTable().size()]; FWeaponState A; A.Ammo = static_cast<int32_t>(G() % (D.Stats.MagazineSize + 1)); int32_t R = static_cast<int32_t>(G() % 90); const int Start = A.Ammo + R; int Shot = 0; double T = 0; for (int i = 0; i < 400; ++i) { T += (G() % 100) / 400.; switch (G() % 5) { case 0: StartReload(D.Stats, A, R, T); StartReload(D.Stats, A, R, T); break; case 1: CancelReload(A); break; case 2: Equip(A, D.Stats.EquipSeconds, T); break; default: Shot += TryFire(D.Stats, A, T, .12) == EFireResult::Fired; } FinishReload(D.Stats, A, R, T); } OK(A.Ammo + R + Shot == Start && A.Ammo >= 0 && R >= 0 && A.Ammo <= D.Stats.MagazineSize); }
	// Switching away and back never beats waiting.
	for (const FWeaponRow& D : WeaponTable()) { FWeaponState A; A.Ammo = 1000; int N = 0; double T = 0; while (T < 30) { if (TryFire(D.Stats, A, T, 0) == EFireResult::Fired) { ++N; Equip(A, .25f, T + .001); T += .002; Equip(A, D.Stats.EquipSeconds, T); } T += .005; } OK(N <= 30 / FireInterval(D.Stats) * 1.02 + 2); OK(D.Stats.EquipSeconds >= .15f); }
	OK(WeaponTable().size() >= 40); { std::set<int> Ids; for (const FWeaponRow& D : WeaponTable()) { OK(Ids.insert(D.Id).second && !FindThrowable(D.Id) && !FindMelee(D.Id)); OK(D.Stats.Damage * D.Stats.Pellets * RarityDamage(4) * (D.Class == EGunClass::Launcher ? 1 : D.Stats.LimbMultiplier) < 200); OK(D.Stats.AdsSeconds >= .149f && D.Stats.AdsSeconds <= .301f); OK(AmmoCap(D.Ammo) >= D.Stats.MagazineSize); } }
	OK(PenetrationScale(20, 25, 1) == 0 && PenetrationScale(20, 5, 1) > PenetrationScale(20, 15, 1) && PenetrationScale(0, 1, 1) == 0 && PenetrationScale(20, 5, 6) == 0);
	{ FWeaponState A; OK(Phase(S, A, 5) == EWeaponPhase::Idle); Equip(A, .4f, 5); OK(Phase(S, A, 5.1) == EWeaponPhase::Equipping); A.Ammo = 3; OK(TryFire(S, A, 5.2) == EFireResult::Equipping); OK(TryFire(S, A, 5.41) == EFireResult::Fired && Phase(S, A, 5.42) == EWeaponPhase::Firing); StartReload(S, A, 9, 6); OK(Phase(S, A, 6.1) == EWeaponPhase::Reloading); }
}
static void Hitboxes() {
	const FBodyFrame F = BodyFrame({0, 0, 88}, 0, 88); const FVec3 O{-1000, 0, 88};
	const auto At = [&](double Y, double Z) { return HitBody(F, O, Normal(FVec3{0, Y, Z} - O), 5000); };
	OK(At(0, 162).Distance > 900 && At(0, 162).Zone == EHitZone::Head); OK(At(0, 120).Zone == EHitZone::Body); OK(At(11, 25).Zone == EHitZone::Limb); OK(At(60, 120).Distance < 0 && At(0, 190).Distance < 0);
	OK(HitBody(BodyFrame({0, 0, 60}, 0, 60), O, Normal(FVec3{0, 0, 162} - O), 5000).Distance < 0);   // crouched: over the head
	// Doors that open in time: a target runs sideways at 6.5 m/s. The shooter aims at what their screen shows.
	for (double Rtt : {.05, .1, .15, .2}) { int Hit = 0, N = 0; const double Interp = .05; FBodyHistory H; const auto Pos = [](double T) { return FVec3{3000, std::sin(T * 1.3) * 500, 88}; };
		for (int i = 0; i < 600; ++i) { const double Now = i / 30.; H.Add(Now, BodyFrame(Pos(Now), 90, 88)); if (i < 40) continue; const double Shot = Now - Rtt / 2, Seen = Shot - Rtt / 2 - Interp; double V = 0; OK(ViewTime(Now, Shot - Rtt / 2, Rtt, Interp, V) == EShotTime::Good); FBodyFrame B; OK(H.Sample(V, B)); const FVec3 Eye{0, 0, 160}; FVec3 Aim = Pos(Seen); Aim.Z = 115; ++N; Hit += HitBody(B, Eye, Normal(Aim - Eye), 9000).Distance > 0; }
		std::printf("  %3.0f ms round trip: %d of %d aimed shots hit\n", Rtt * 1000, Hit, N); OK(Rtt > .16 ? Hit > N * .35 : Hit == N); }
	double V = 0; OK(ViewTime(10, 10.2, .05, .05, V) == EShotTime::Rejected && ViewTime(10, 9, .05, .05, V) == EShotTime::Rejected && ViewTime(10, NAN, .05, .05, V) == EShotTime::Rejected);
	OK(ViewTime(10, 9.75, .02, .05, V) == EShotTime::Adjusted && V > 9.9);   // claims an old moment on a fast connection: gets the real one
	OK(ViewTime(10, 9.6, .4, .05, V) == EShotTime::Good && Near(V, 9.8));
}
static void Explosives() {
	for (const FThrowable& T : Throwables()) for (float D = 0; D < 2000; D += 7) { const float X = BlastDamage(T.Blast, D, 1, false); OK(X <= MaxBlastToPlayer && X < 200 && X >= 0 && BlastDamage(T.Blast, D, 0, false) == 0 && BlastDamage(T.Blast, D, .33f, false) <= X && Length(BlastPush(T.Blast, {}, {D, 0, 0}, 1)) <= T.Blast.KnockMax + .01); }
	FBlast Huge; Huge.Damage = 1e6; OK(BlastDamage(Huge, 0, 1, false) == MaxBlastToPlayer); OK(BlastDamage(Huge, 100, 1, true) < BlastDamage(Huge, 100, 1, false) + 1); OK(BlastDamage(Huge, NAN, 1, false) == 0);
	const FThrowable& Frag = *FindThrowable(70); OK(CookedFuse(Frag, 1) < Frag.Fuse && CookedFuse(Frag, 99) == 0 && CookedFuse(Frag, -5) == Frag.Fuse); OK(CookedFuse(*FindThrowable(72), 99) == FindThrowable(72)->Fuse);
	// The preview line and the real flight are the same arc, and everything comes to rest.
	for (const FThrowable& T : Throwables()) { FVec3 P{0, 0, 150}, V{T.Speed * .8, 0, T.Speed * .6}; const auto Line = PreviewArc(T.Flight, P, V, 4, [](const FVec3&, const FVec3& B) { return B.Z < 0; }); int Steps = 0; bool bMoving = true; FVec3 First; bool bLanded = false; while (bMoving && Steps < 3600) { StepFlight(T.Flight, P, V, FlightStep); ++Steps; if (P.Z < 0) { if (!bLanded) { First = P; bLanded = true; } P.Z = 0; bMoving = BounceOff(T.Flight, V, {0, 0, 1}); } } OK(!bMoving); OK(Length(First - Line.back()) < 1); OK(First.X > 600 && First.X < 5000); }
	OK(SegmentHitsSphere({0, 0, 0}, {100, 0, 0}, {{50, 5, 0}, 10}) && !SegmentHitsSphere({0, 0, 0}, {100, 0, 0}, {{150, 0, 0}, 10}));
	OK(FlashStrength(100, 1600, 1, true) == 1 && FlashStrength(100, 1600, -1, true) < .3f && FlashStrength(100, 1600, 1, false) == 0 && FlashStrength(1700, 1600, 1, true) == 0);
}
static void Melee() {
	const FMelee& Blade = *FindMelee(80); FMeleeState S; int N = 0; std::vector<int> Steps; for (int i = 0; i < 30000; ++i) if (S.Begin(Blade, 1 + i * .001, 0)) { ++N; Steps.push_back(S.Step); } OK(N <= 30 / SwingSeconds(Blade) + 2); OK(Steps[0] == 0 && Steps[1] == 1 && Steps[2] == 2 && Steps[3] == 0);   // a speed cheat gains nothing
	OK(S.Mark(1) && !S.Mark(1) && S.Mark(2) && S.Mark(3) && S.Mark(4) && !S.Mark(5));
	const FVec3 Eye{0, 0, 160}; OK(InReach(Blade, Eye, {1, 0, 0}, {180, 0, 160}, 34) >= 0); OK(InReach(Blade, Eye, {1, 0, 0}, {400, 0, 160}, 34) < 0); OK(InReach(Blade, Eye, {1, 0, 0}, {-180, 0, 160}, 34) < 0); OK(InReach(Blade, Eye, {1, 0, 0}, {0, 190, 160}, 34) < 0);
	const FMelee& Hammer = *FindMelee(81); FMeleeState H; H.Begin(Hammer, 10, 0); OK(H.Begin(Hammer, 12, 999) && H.Charge <= 1); H.Begin(Hammer, 12 + SwingSeconds(Hammer), 5); OK(H.Charge < .1f);   // a charge needs real time
	for (const FMelee& M : MeleeWeapons()) { OK(MeleeDamage(M, M.Combo - 1, 1, true, true, 4) < 130); OK(MeleeDamage(M, 0, 0, false, true, 0) <= M.Damage * 1.31f); OK(std::fabs(SwingAngle(M, 0, 0)) <= M.ArcDeg / 2 + .01); }
}
static void Lag() {
	FPositionHistory H; FVec3 P; OK(!H.Sample(0, 0, .2, P));
	for (int i = 0; i < 100; ++i) H.Add(i * 0.1, {i * 10.0, 0, 0});
	OK(H.Num() == FPositionHistory::Cap); OK(H.Sample(9.85, 9.9, .2, P) && Near(P.X, 985)); OK(H.Sample(0, 9.9, .2, P) && Near(P.X, 970)); OK(H.Sample(99, 9.9, .2, P) && Near(P.X, 990));
	H.Add(1.0, {0, 0, 0}); OK(H.Sample(9.9, 9.9, .2, P) && Near(P.X, 990));
}
static void Inv() {
	FInventoryRules I; OK(I.Add({7, 25, ERarity::Common}, 10) == 0); OK(I.Total(7) == 25); OK(I.Add({7, 5, ERarity::Common}, 10) == 0); OK(I.Slots[2].Count == 10); OK(I.Slots[3].ItemId == 0);
	OK(I.Add({8, 1, ERarity::Rare}, 1) == 0); OK(I.Add({8, 1, ERarity::Rare}, 1) == 0); OK(I.Add({8, 1, ERarity::Rare}, 1) == 1);
	OK(I.Remove(0, 999).Count == 10); OK(I.Remove(0, 1).Count == 0); OK(I.Remove(-1, 1).Count == 0); OK(I.Remove(1, -5).Count == 0); OK(I.Swap(0, 4)); OK(!I.Swap(0, 9)); OK(I.Add({7, -3, ERarity::Common}, 10) == 0);
	std::vector<FLootEntry> T = {{1, 70}, {2, 0}, {3, 30}}; std::mt19937 G(1); std::uniform_real_distribution<double> U(0, 1); int C[3] = {};
	for (int i = 0; i < 100000; ++i) ++C[PickWeighted(T, U(G))]; OK(C[1] == 0); OK(Near(C[0] / 1e5, .7, .01)); OK(PickWeighted({}, .5) == -1); OK(PickWeighted(T, 1.0) == 2);
}
static void Build() {
	OK(AddMaterial(495, 20) == 500); OK(AddMaterial(10, -5) == 10); OK(CellOf(-1, CellXY) == -1); OK(CellOf(399, CellXY) == 0);
	float Hp = 100; int Got = 0; while (Hp > 0) { Got += HarvestYield(Hp, 100, 17, 33); Hp -= 17; } OK(Got == 33);
	OK(Near(HpWhileBuilding(EMaterial::Timber, 0), 64)); OK(Near(HpWhileBuilding(EMaterial::Timber, 99), 160));
	FStructure S; const FPieceKey W{0, 0, 0, EPiece::WallX}, F{0, 0, 1, EPiece::Floor}, F2{1, 0, 1, EPiece::Floor}, W2{2, 0, 0, EPiece::WallX};
	OK(!S.Place(F, false)); OK(S.Place(W, true)); OK(!S.Place(W, true)); OK(S.Place(F, false)); OK(S.Place(F2, false)); OK(!S.Place({5, 5, 1, EPiece::Floor}, false));
	OK(S.Destroy(W).size() == 2); OK(S.Num() == 0);
	S.Place(W, true); S.Place(F, false); S.Place(F2, false); S.Place(W2, true); OK(S.Destroy(W).empty()); OK(S.Num() == 3); OK(S.Destroy(W).empty());
}
static void Match() {
	std::mt19937 G(2); std::uniform_real_distribution<double> U(0, 1); bool In = true;
	for (int i = 0; i < 5000; ++i) { FCircle C{0, 0, 1500}; for (const auto& P : DefaultStorm()) { const FCircle N = NextCircle(C, P.EndRadius, U(G), U(G)); In &= std::hypot(N.X - C.X, N.Y - C.Y) + N.R <= C.R + 1e-6; C = N; } } OK(In);
	float Prev = 1e9, Total = 0; bool Shr = true; for (const auto& P : DefaultStorm()) { Shr &= P.EndRadius < Prev; Prev = P.EndRadius; Total += P.WaitSec + P.ShrinkSec; } OK(Shr); OK(Near(Prev, 0)); OK(Total >= 14 * 60 && Total <= 22 * 60);
	OK(InStorm({0, 0, 10}, 11, 0)); OK(!InStorm({0, 0, 10}, 10, 0)); OK(Near(LerpCircle({0, 0, 10}, {4, 0, 0}, .5).R, 5));
	FPlacementTracker T; T.AddPlayer(1, 1); T.AddPlayer(2, 1); T.AddPlayer(3, 2); T.AddPlayer(4, 3);
	OK(T.Eliminate(1) == 0); OK(T.Eliminate(1) == 0); OK(T.Eliminate(4) == 3); OK(!T.IsOver()); OK(T.Eliminate(2) == 2); OK(T.IsOver()); OK(T.Winner() == 2); OK(T.PlayersAlive() == 1); OK(T.Eliminate(77) == 0);
	const auto A = AssignTeams({{1}, {2, 3, 4}, {5, 6}, {7}}, 4); OK(A.size() == 2); std::size_t N = 0; for (const auto& X : A) { N += X.size(); OK(X.size() <= 4); } OK(N == 7); OK(AssignTeams({{1, 2, 3}}, 2).empty());
	OK(XpForMatch(1, 5, 20) == 750); OK(XpForMatch(50, -4, 0) == 0); OK(XpForMatch(0, 0, 0) == 0);
}
static void Net() {
	FTokenBucket B(5, 10); int N = 0; for (int i = 0; i < 1000; ++i) N += B.Take(i * 0.001); OK(N >= 14 && N <= 15);
	OK(IsShotPlausible(10, 1, 0, 0)); OK(!IsShotPlausible(500, 1, 0, 0)); OK(!IsShotPlausible(0, 5, 0, 0)); OK(!IsShotPlausible(0, NAN, 0, 0));
	OK(Near(TouchStick(5, 0, 100).X, 0)); OK(Near(TouchStick(500, 0, 100).X, 1)); const auto S = TouchStick(70, 70, 100); OK(std::hypot(S.X, S.Y) <= 1.0001);
	OK(Near(AimSlowdown(0, 5, .6f), .6)); OK(Near(AimSlowdown(9, 5, .6f), 1));
}

static void Ground() {
	const FGroundTuning G;
	OK(Near(GroundSpeed(G, false, false, true, 1, false), 450)); OK(Near(GroundSpeed(G, false, true, true, 1, false), 750)); OK(Near(GroundSpeed(G, true, false, true, 1, false), 250));
	OK(Near(GroundSpeed(G, false, false, true, 0, false), 405)); OK(Near(GroundSpeed(G, false, false, true, -1, false), 337.5)); OK(Near(GroundSpeed(G, false, false, true, 1, true), 315));
	OK(IsSprintAngle(G, std::cos(49.f * 0.0174533f))); OK(!IsSprintAngle(G, std::cos(51.f * 0.0174533f))); OK(IsSprintAngle(G, std::cos(50.f * 0.0174533f)));
	const FSlideTuning S; OK(Near(SpeedLimit(G, S, true), 1050));
	FSprintBlock B; B.Block(10, 0.25, 0.3); OK(B.IsBlocked(10.1)); OK(!B.IsEnforced(10.1)); OK(!B.IsBlocked(10.3));
	for (double T = 10; T < 11; T += 0.1) B.Block(T, 0.25, 0.3);
	OK(B.IsEnforced(10.9)); OK(!B.IsEnforced(11.5));   // long bursts are enforced, short ones are never corrected
	for (int Y = 0; Y < 360; ++Y) { const FMoveBits M = UnpackMoveBits(PackMoveBits({true, false, true, static_cast<float>(Y - 180)})); OK(M.bSprint && !M.bSlide && M.bInput); OK(std::fabs(WrapDeg(M.Yaw - (Y - 180))) <= 5.63f); }
	OK(!UnpackMoveBits(PackMoveBits({false, true, false, 90})).bInput);
}
static void Slide() {
	const FSlideTuning T; FSlideState S;
	OK(StepSlide(S, T, true, true, 599, .016f) == ESlideEvent::None); OK(StepSlide(S, T, true, false, 900, .016f) == ESlideEvent::None);
	OK(StepSlide(S, T, true, true, 750, .016f) == ESlideEvent::Entered);
	float Time = 0; while (S.bSliding && Time < 5) { StepSlide(S, T, true, true, 750, .016f); Time += .016f; }
	OK(Near(Time, 1.1, .03));
	for (int i = 0; i < 200; ++i) OK(StepSlide(S, T, true, true, 900, .016f) == ESlideEvent::None);   // holding the key never chains slides
	// Spamming the key for 10 s: cooldown limits it to one slide per 0.6 s plus its own length.
	S = {}; int Entries = 0; for (int i = 0; i < 625; ++i) Entries += StepSlide(S, T, i % 2 == 0, true, 750, .016f) == ESlideEvent::Entered;
	OK(Entries <= 17); OK(Entries >= 10);
	FVel2 V = SlideEntry({750, 0}, T); OK(Near(V.X, 862.5)); V = SlideEntry({990, 0}, T); OK(Near(V.Size(), 1000));
	// A steep 45 degree hill for 30 s never passes the cap; flat ground always slows down; steering cannot add speed beyond it.
	V = {700, 0}; for (int i = 0; i < 1875; ++i) { V = SlideStep(V, T, {980 * .5, 0}, {1, 0}, .016f); if (V.Size() > 1000.001) { OK(false); break; } } OK(V.Size() <= 1000.001);
	V = {862, 0}; double Last = V.Size(); bool bSlower = true; for (int i = 0; i < 60; ++i) { V = SlideStep(V, T, {}, {}, .016f); bSlower &= V.Size() < Last; Last = V.Size(); } OK(bSlower);
}
static void Falling() {
	const FFallTuning T; const float G = 980 * 1.6f;
	float Prev = -1; for (float V = 0; V < 5000; V += 10) { const float D = FallDamage(T, V); OK(D >= Prev); Prev = D; }
	OK(FallDamage(T, NAN) == 0); OK(FallDamage(T, 1100) == 0); OK(FallDamage(T, 3000) >= 1000);
	OK(ClassifyLanding(T, 860) == ELanding::Soft); OK(ClassifyLanding(T, 1000) == ELanding::Hard); OK(ClassifyLanding(T, 1101) == ELanding::Heavy);
	// Falling from fixed heights, simulated in steps at three frame rates, matches the formula and gives the same damage class.
	for (const float H : {100.f, 300.f, 600.f, 1200.f, 2500.f, 6000.f}) for (const float Dt : {1 / 30.f, 1 / 60.f, 1 / 144.f}) {
		float Z = H, V = 0; while (Z > 0) { const float Before = V; V = std::min(4000.f, V + G * Dt); Z -= (Before + V) * .5f * Dt; }
		const float Want = ImpactSpeed(H, G, 4000); OK(std::fabs(V - Want) <= G * Dt + 1); }
	OK(FallDamage(T, ImpactSpeed(300, G, 4000)) == 0); OK(FallDamage(T, ImpactSpeed(1200, G, 4000)) > 0); OK(FallDamage(T, ImpactSpeed(6000, G, 4000)) >= 1000);
	FMoveState S; S.AirTime = .05f; OK(InCoyoteTime(S, true, .1f)); S.bJumped = true; OK(!InCoyoteTime(S, true, .1f)); S = {}; S.AirTime = .11f; OK(!InCoyoteTime(S, true, .1f)); OK(!InCoyoteTime({}, false, .1f));
}
/** The owner predicts, the server repeats the same moves 150 ms later, and a wrong result is sent back. Same rules on both sides must mean no corrections. */
struct FSimMove { bool bSprint, bSlide; float Dt; };
struct FSim { double X = 0, V = 0; FMoveState S;
	void Step(const FSimMove& M) { const FSlideTuning T; const FGroundTuning G;
		if (StepSlide(S.Slide, T, M.bSlide, true, static_cast<float>(V), M.Dt) == ESlideEvent::Entered) V = SlideEntry({V, 0}, T).X;
		if (S.Slide.bSliding) V = SlideStep({V, 0}, T, {}, {}, M.Dt).X; else { const double Max = GroundSpeed(G, M.bSlide, M.bSprint, true, 1, false); V += std::clamp(Max - V, -2400.0 * M.Dt, 2400.0 * M.Dt); }
		X += V * M.Dt; } };
static int RunLatency(bool bCheat) {
	FSim Client, Server; std::deque<std::pair<double, FSimMove>> Wire; std::mt19937 R(7); int Corrections = 0; double Now = 0; std::deque<double> Predicted;
	for (int i = 0; i < 600; ++i) {
		const float Dt = 1.f / (50 + R() % 40); Now += Dt; const FSimMove M{(i / 90) % 3 != 2, (i % 110) > 80, Dt};
		Client.Step(M); if (bCheat) Client.X += 3; Predicted.push_back(Client.X); Wire.push_back({Now + .075 + (R() % 20) * .001, M});
		while (!Wire.empty() && Wire.front().first <= Now) { Server.Step(Wire.front().second); Wire.pop_front(); if (std::fabs(Server.X - Predicted.front()) > 1) { ++Corrections; const double D = Server.X - Predicted.front(); Client.X += D; for (double& P : Predicted) P += D; } Predicted.pop_front(); } }
	return Corrections; }
static void Latency() { OK(RunLatency(false) < 3); OK(RunLatency(true) > 100); }
static void Input() {
	const auto& B = DefaultBindings(); std::set<std::string> Names; using C = EInputContext;
	for (const FBinding& X : B) { Names.insert(X.Action); OK(*X.Key || *X.Pad); }
	for (const char* N : {"MoveForward", "Jump", "Sprint", "Crouch", "Fire", "Aim", "Reload", "Interact", "Deploy", "SwimUp", "BuildPlace", "SpectateNext", "UIConfirm", "VehicleForward", "Slot5", "Map", "Menu"}) OK(Names.count(N) == 1);
	for (int i = 0; i < static_cast<int>(C::Count); ++i) if (static_cast<C>(i) != C::Airborne) { bool b = false; for (const FBinding& X : B) b |= X.Context == static_cast<C>(i); OK(b); }
	// No key means two things inside one context.
	const auto Def = [](const FBinding& X, bool bPad) { return std::string(bPad ? X.Pad : X.Key); };
	for (const FBinding& X : B) { OK(FindConflict(X.Action, X.Key, Def).empty()); OK(FindConflict(X.Action, X.Pad, Def).empty()); }
	// Every set of contexts: a key reaches exactly one action, the one in the highest context.
	for (int Mask = 0; Mask < 256; ++Mask) {
		std::vector<C> Stack{C::Ground}; for (int i = 0; i < 8; ++i) if (Mask >> i & 1) Stack.push_back(static_cast<C>(i));
		const auto Active = ActiveContexts(Stack); std::map<std::string, int> Fired; std::set<std::string> Taken;
		for (std::size_t i = 1; i < Active.size(); ++i) OK(ContextPriority(Active[i - 1]) >= ContextPriority(Active[i]));
		for (const C X : Active) { std::set<std::string> Here; for (const FBinding& Y : B) if (Y.Context == X) for (const char* K : {Y.Key, Y.Pad}) if (*K && !Taken.count(K)) { ++Fired[K]; Here.insert(K); } Taken.insert(Here.begin(), Here.end()); }
		bool b = true; for (const auto& F : Fired) b &= F.second == 1; OK(b);
		if (Mask >> static_cast<int>(C::UI) & 1) { OK(Active.size() == 1); OK(Active[0] == C::UI); } }
	// Rebind every action to a free key, "restart" from what was saved, then reset.
	std::map<std::pair<std::string, bool>, std::string> Saved; const auto Cur = [&](const FBinding& X, bool bPad) { const auto It = Saved.find({X.Action, bPad}); return It != Saved.end() ? It->second : Def(X, bPad); };
	int N = 0; for (const FBinding& X : B) if (X.bRebindable) { const std::string K = "Key" + std::to_string(N++); OK(FindConflict(X.Action, K, Cur).empty()); Saved[{X.Action, false}] = K; }
	OK(N > 40); const auto Reloaded = Saved; int i = 0; for (const FBinding& X : B) if (X.bRebindable) { const bool b = Reloaded.at({X.Action, false}) == "Key" + std::to_string(i++); OK(b); }
	Saved.clear(); for (const FBinding& X : B) OK(Cur(X, false) == X.Key);
	OK(FindConflict("Jump", "R", Cur) == "Reload"); OK(FindConflict("Deploy", "R", Cur).empty()); OK(FindConflict("Jump", "", Cur).empty());
	OK(!IsRebindable("DebugOverlay")); OK(!IsRebindable("Nope")); OK(IsReservedKey("Escape")); OK(!IsReservedKey("Q"));
	OK(StickResponse(.1f, .1f, .15f, 1.6f).X == 0); OK(Near(StickResponse(1, 0, .15f, 1.6f).X, 1)); OK(StickResponse(NAN, 0, .15f, 1).X == 0); OK(StickResponse(.5f, 0, .15f, 1.6f).X < .41f);
	FInputBuffer Buf; Buf.Press(.12f); float T = 0; while (Buf.IsLive()) { Buf.Step(.01f); T += .01f; } OK(Near(T, .12, .011));
	FHoldToggle H; OK(H.Press(false)); OK(!H.Release(false)); OK(H.Press(true)); OK(H.Release(true)); OK(!H.Press(true));
}
static void Dev() {
	const auto Go = [](std::vector<std::string> W) { return ParseDevCommand(W); };
	std::set<std::string> Names; for (const FDevCommand& C : DevCommands()) Names.insert(C.Name);
	for (const char* N : {"uc.god", "uc.heal", "uc.giveweapon", "uc.giveammo", "uc.givemats", "uc.teleport", "uc.setzone", "uc.skipphase", "uc.spawnloot", "uc.killme", "uc.ghost", "uc.timescale"}) OK(Names.count(N) == 1);
	OK(Names.size() == DevCommands().size());
	OK(Go({"uc.god"}).Command); OK(!Go({}).Command); OK(!Go({"uc.nope"}).Command); OK(!Go({"uc.god", "1"}).Command); OK(!Go({"uc.teleport", "1", "2"}).Command);
	const auto W = Go({"uc.giveweapon", "10"}); OK(W.Command && W.Args.size() == 2 && W.Args[1] == 0); OK(Go({"uc.giveweapon", "10", "4"}).Args[1] == 4);
	for (const char* Bad : {"nan", "inf", "-inf", "1e999", "5", "", "4x", "0x", " "}) OK(!Go({"uc.giveweapon", "10", Bad}).Command);
	OK(!Go({"uc.timescale", "0"}).Command); OK(Go({"uc.timescale", "0.5"}).Command);
}
static void Locomotion() {
	const FAnimTuning T; FAnimInput In; FAnimPose P; const auto Run = [&](float S) { for (float t = 0; t < S; t += 1 / 60.f) StepAnim(T, In, P, 1 / 60.f); };
	Run(.5f); OK(P.State == ELoco::Idle); OK(P.bFeetPlanted);
	In.AccX = 1; In.VelX = 100; Run(.05f); OK(P.State == ELoco::Start); In.VelX = 450; Run(.4f); OK(P.State == ELoco::Move); OK(Near(P.Stride * P.PlayRate * 450, 450, 1)); OK(P.Sector == 0);
	In.VelY = 450; In.VelX = 0; Run(.1f); OK(P.Sector == 2); OK(Near(P.Direction, 90)); In.VelY = -450; Run(.1f); OK(P.Sector == 6); In.VelX = -450; In.VelY = 0; In.AccX = -1; Run(.5f); OK(P.Sector == 4);
	In.AccX = 1; In.VelX = -400; Run(.02f); OK(P.State == ELoco::Pivot); In.VelX = 300; Run(.5f); OK(P.State == ELoco::Move);
	In.AccX = 0; In.VelX = 200; Run(.05f); OK(P.State == ELoco::Stop); In.VelX = 0; Run(.5f); OK(P.State == ELoco::Idle);
	for (int s = 0; s < 8; ++s) { uint8_t Last = static_cast<uint8_t>(s); int Flips = 0; for (int i = 0; i < 100; ++i) { const uint8_t N = DirectionSector(s * 45.f + 22.5f + (i % 2 ? 2.f : -2.f), Last); Flips += N != Last; Last = N; } OK(Flips <= 1); }   // no flicker on a border
	In.ActorYaw = 50; Run(.1f); OK(Near(P.RootYawOffset, -50, 1)); OK(P.State == ELoco::Idle); In.ActorYaw = 75; Run(.02f); OK(P.State == ELoco::TurnInPlace); Run(1); OK(P.State == ELoco::Idle); OK(std::fabs(P.RootYawOffset) < 1.01f);
	In.Mode = EAnimMode::Air; In.VelZ = 500; Run(.1f); OK(P.State == ELoco::JumpRise); In.VelZ = -500; Run(.1f); OK(P.State == ELoco::Fall);
	for (uint8_t K = 0; K < 3; ++K) { In.Mode = EAnimMode::Air; Run(.1f); In.Mode = EAnimMode::Ground; In.VelZ = 0; ++In.LandCount; In.LandKind = K; Run(.02f); OK(P.State == static_cast<ELoco>(static_cast<int>(ELoco::LandSoft) + K)); Run(1); OK(P.State == ELoco::Idle); }
	const std::pair<EAnimMode, ELoco> Modes[] = {{EAnimMode::Slide, ELoco::Slide}, {EAnimMode::Swim, ELoco::Swim}, {EAnimMode::Climb, ELoco::Climb}, {EAnimMode::Mantle, ELoco::Mantle}, {EAnimMode::Parachute, ELoco::Parachute}, {EAnimMode::Glide, ELoco::Glide}, {EAnimMode::Knocked, ELoco::Knocked}, {EAnimMode::Crouch, ELoco::Crouch}};
	for (const auto& M : Modes) { In.Mode = M.first; Run(.05f); OK(P.State == M.second); In.Mode = EAnimMode::Ground; Run(.5f); }
	// Random input for ten minutes: every output stays finite and limited.
	std::mt19937 R(3); bool bSane = true; for (int i = 0; i < 36000; ++i) { const auto U = [&] { return R() % 2001 / 1000.f - 1; }; In.VelX = U() * 1000; In.VelY = U() * 1000; In.AccX = U(); In.AccY = U(); In.ActorYaw = U() * 1e5f; In.Mode = static_cast<EAnimMode>(R() % 10); StepAnim(T, In, P, R() % 50 / 1000.f);
		bSane &= std::fabs(P.Lean) <= 12.01f && std::fabs(P.RootYawOffset) <= 90.01f && std::isfinite(P.Direction) && P.Sector < 8 && P.State < ELoco::Count && P.Stride >= .6f && P.PlayRate <= 1.35f; } OK(bSane);
	FFootLock F; for (int i = 0; i < 20; ++i) F.Step(1, 10, 0, 20, .016f); OK(F.bHeld && F.Alpha == 1); F.Step(1, 25, 0, 20, .016f); OK(F.bHeld && F.X == 10); F.Step(1, 31, 0, 20, .016f); OK(!F.bHeld);
	for (float A = -90; A <= 90; A += 7) { const FSpineSplit S = SplitAim(A); OK(Near(S.Spine[0] + S.Spine[1] + S.Spine[2] + S.Neck + S.Head, A, .01)); OK(std::fabs(S.Spine[2]) <= 31.6f); }
}
static void Actions() {
	using A = EAction; using I = EInterrupt;
	for (int i = 1; i < static_cast<int>(A::Count); ++i) { const A X = static_cast<A>(i); OK(CanStartAction(A::None, X)); OK(StopsAction(X, I::Death)); OK(ActionRule(X).BlendIn > 0); OK(CanStartAction(X, A::HitReact)); }
	OK(!StopsAction(A::ReloadFull, I::Damage)); OK(StopsAction(A::ReloadFull, I::WeaponSwitch)); OK(!StopsAction(A::ReloadFull, I::Sprint)); OK(!CanStartAction(A::ReloadFull, A::Inspect)); OK(CanStartAction(A::ReloadFull, A::Equip));
	OK(StopsAction(A::Emote, I::Move)); OK(StopsAction(A::Emote, I::Damage)); OK(StopsAction(A::Inspect, I::Sprint)); OK(!StopsAction(A::Heal, I::Damage)); OK(StopsAction(A::Heal, I::WeaponSwitch)); OK(!StopsAction(A::None, I::Death)); OK(!CanStartAction(A::None, A::Count));
	OK(Near(FitRate(2.2f, 1.1f), 2)); OK(Near(FitRate(0, 1), 1)); OK(Near(FitRate(100, 1), 4));
	OK(HitSide(-1, 0) == EHitSide::Front); OK(HitSide(1, 0) == EHitSide::Back); OK(HitSide(0, 1) == EHitSide::Left); OK(HitSide(0, -1) == EHitSide::Right);
	for (int S = 0; S < 4; ++S) for (int H = 0; H < 2; ++H) for (uint8_t K = 0; K < 8; ++K) { const FHitCue C = UnpackHit(PackHit({static_cast<EHitSide>(S), H == 1, K})); OK(static_cast<int>(C.Side) == S && C.bHead == (H == 1) && C.Strength == K); }
	OK(DeathPose({EHitSide::Left, false, 1}, false, false, false) == EDeathPose::Left); OK(DeathPose({EHitSide::Left, true, 1}, false, false, false) == EDeathPose::Headshot); OK(DeathPose({}, true, false, false) == EDeathPose::Fall); OK(StartsAsRagdoll(EDeathPose::Explosion)); OK(!StartsAsRagdoll(EDeathPose::Back));
	OK(DeathImpulse(1e9f, false) <= 4500); OK(DeathImpulse(0, true) >= 600);
	TRagdollBudget<int> B; int F = -1, Frozen = 0; for (int i = 0; i < 50; ++i) { if (B.Add(i, i * .01, F)) { ++Frozen; OK(F == i - 8); } OK(B.Active() <= 8); } OK(Frozen == 42);
	int Out = -1, N = 0; OK(!B.PopExpired(7.9, Out)); while (B.PopExpired(9, Out)) { OK(Out == N); ++N; } OK(N == 50); OK(B.Items.empty());
}
static void Looks() {
	const FAppearance Zero; for (const uint8_t X : Zero.Face) OK(ByteToMorph(X) == 0); OK(Sanitise(Zero) == Zero); OK(FaceSliders().size() >= 20 && FaceSliders().size() <= 30);
	for (const FFaceSlider& S : FaceSliders()) { OK(S.Min < 0 && S.Max > 0 && S.Min >= -1 && S.Max <= 1); OK(Near(ByteToMorph(MorphToByte(S.Max)), S.Max, .005)); OK(Near(ByteToMorph(MorphToByte(S.Min)), S.Min, .005)); }
	OK(MorphToByte(0) == 128); OK(MorphToByte(NAN) == 128); OK(MorphToByte(9) == 255); OK(LookRange(ELook::HairStyle).Count == 10);
	const auto& P = AppearancePresets(); OK(P.size() == 12); for (std::size_t i = 0; i < P.size(); ++i) { OK(Sanitise(P[i]) == P[i]); for (std::size_t j = 0; j < i; ++j) OK(!(P[i] == P[j])); }
	std::set<std::string> Seen; for (uint32_t i = 0; i < 2000; ++i) { const FAppearance A = RandomAppearance(i); FAppearance B; const std::string H = ToHex(A); Seen.insert(H); OK(FromHex(H, B) && A == B); } OK(Seen.size() == 2000); OK(RandomAppearance(5) == RandomAppearance(5));
	FAppearance Wild; Wild.Face.fill(255); Wild.Look.fill(255); FAppearance Out; OK(!FromHex(ToHex(Wild), Out)); OK(FromHex(ToHex(Sanitise(Wild)), Out));
	std::string H = ToHex(Zero); OK(H.size() == 66); OK(!FromHex("", Out)); OK(!FromHex(H + "00", Out)); H[5] = 'G'; OK(!FromHex(H, Out)); H = ToHex(Zero); H[1] = '2'; OK(!FromHex(H, Out));
	FAppearanceHistory Hs; FAppearance A; for (int i = 1; i <= 100; ++i) { A.Look[0] = static_cast<uint8_t>(i); Hs.Commit(A); } Hs.Commit(A); OK(Hs.Current().Look[0] == 100); int U = 0; while (Hs.CanUndo()) { Hs.Undo(); ++U; } OK(U == 63);
	OK(Hs.Redo().Look[0] == 38); A.Look[0] = 200; Hs.Commit(A); OK(!Hs.CanRedo()); OK(Hs.Undo().Look[0] == 38);
	OK(MergeHidden({}) == 0); OK(MergeHidden({RegionTorso, RegionHair | RegionTorso, 1024}) == (RegionTorso | RegionHair));
	EOutfitDetail D = EOutfitDetail::Full; int Flips = 0; for (int i = 0; i < 100; ++i) { const EOutfitDetail N = OutfitDetail(i % 2 ? 4520.f : 4480.f, D); Flips += N != D; D = N; } OK(Flips <= 2); OK(OutfitDetail(100, EOutfitDetail::Merged) == EOutfitDetail::Full); OK(OutfitDetail(3000, EOutfitDetail::Full) == EOutfitDetail::NoMorphs);
	OK(UseCloth(2, EOutfitDetail::Full, false)); OK(!UseCloth(1, EOutfitDetail::Full, false)); OK(!UseCloth(3, EOutfitDetail::Full, true)); OK(!UseCloth(3, EOutfitDetail::Merged, false));
}
static void Privacy() {
	for (const FTelemetryField& F : TelemetryFields) { OK(!IsForbiddenKey(F.Name)); OK(FindEvent(F.Event)); OK(MaySend(F.Event, F.Name, "ok")); OK(!MaySend(F.Event, F.Name, "someone@example.com")); OK(!MaySend(F.Event, F.Name, "192.168.1.20")); }
	for (const char* K : {"email", "E-Mail", "authToken", "IP_address", "ticket", "player_name"}) OK(IsForbiddenKey(K));
	OK(LooksSensitive("Bearer abc")); OK(LooksSensitive("eyJhbGciOiJIUzI1NiIsInR5cCI6")); OK(!LooksSensitive("123e4567-e89b-42d3-a456-426614174000")); OK(!LooksSensitive("5.5.1")); OK(!MaySend("login", "email", "x")); OK(!MaySend("nope", "ok", "true"));
	OK(MayCollect(1, true, false)); OK(!MayCollect(0, true, false)); OK(!MayCollect(2, false, false)); OK(MayCollect(0, true, true));
	int N = 0; for (int i = 0; i < 20000; ++i) N += IsSampled("s" + std::to_string(i), "elimination", .25); OK(N > 4700 && N < 5300); OK(!IsSampled("s", "e", 0)); OK(IsSampled("s", "e", 1));
}
static void Camera() {
	for (double Z : {1.0, 2.0, 4.0, 8.0}) { const double F = ScopeFov(90, Z); OK(Near(std::tan(45 * DegToRad) / std::tan(F / 2 * DegToRad), Z)); OK(Near(ZoomSensitivity(90, F), 1 / Z)); }
	OK(Near(ScopeFov(90, 4), 28.072, .01)); OK(ClampFov(200) == 110); OK(ClampFov(10) == 80); OK(ClampFov(NAN) == 90);
	for (double M : {5.0, 25.0, 100.0}) for (double Side : {60.0, -60.0}) {   // camera 260 cm behind, over the shoulder; the shot must land on the crosshair point
		const FVec3 Cam{-260, Side, 70}, Muzzle{60, 15, 45}, View = Normal({1, 0.05, -0.02}); const double D = M * 100 + 260; const FVec3 Want = Cam + View * D, Dir = Converge(Cam, View, Muzzle, D);
		const FVec3 At = Muzzle + Dir * Length(Want - Muzzle); OK(Length(At - Want) < 0.01); }
	{ const FVec3 Dir = Converge({-260, 60, 70}, {1, 0, 0}, {60, 15, 45}, 10); OK(Dir.X > 0.9); }   // wall between camera and character: still fires forward
	for (float T : {.15f, .22f, .3f}) { float A = 0, S = 0; while (A < 1 && S < 1) { A = StepAds(A, true, T, 1 / 120.f); S += 1 / 120.f; } OK(Near(S, T, .012)); }
	// Tight corridor, stairs, sudden build piece: never past the hard limit, no jump bigger than needed, returns smoothly.
	float Arm = 260; for (int i = 0; i < 600; ++i) { const float Hard = i < 100 ? 260 : i < 200 ? 90.f : i < 400 ? 120 + 60 * std::sin(i * .3f) : 400; const float Was = Arm; Arm = StepArm(Arm, 260, Hard, Hard - 25, 1 / 60.f); OK(Arm <= Hard && Arm >= 0); if (Arm > Was) OK(Arm - Was < 30); }
	OK(Arm > 250);
	FShoulder S; for (int i = 0; i < 60; ++i) S.Step(.1f, 1, 1 / 60.f); OK(S.Shown == -1 && S.Preferred == 1); for (int i = 0; i < 60; ++i) S.Step(1, 1, 1 / 60.f); OK(S.Shown == 1);
	for (int i = 0; i < 60; ++i) S.Step(.1f, .1f, 1 / 60.f); OK(S.Shown == 1);   // both sides blocked: stay
	FShake K; K.Add(5); OK(K.Trauma == 1); FVec3 R = K.Step(.01f, 0); OK(Near(Length(R), 0)); for (int i = 0; i < 100; ++i) { R = K.Step(.01f, 1); OK(Length(R) < 4.5); } OK(K.Trauma == 0);
	OK(ExplosionTrauma(0, 500, 1) == 1); OK(ExplosionTrauma(1600, 500, 1) == 0); OK(ExplosionTrauma(300, 500, 1) > ExplosionTrauma(900, 500, 1)); OK(LowHealthVignette(80, 1) == 0 && LowHealthVignette(5, 1) > .4f && LowHealthVignette(0, 1) == 0);
	OK(PickPose({true, true, false, false, false, false, false}) == ECamPose::Ads); OK(PickPose({true, false, false, false, false, true, false}) == ECamPose::Freefall);
	OK(Near(ScopeSway(7, 3, .4).X, ScopeSway(7, 3, .4).X)); for (int i = 0; i < 500; ++i) OK(std::hypot(ScopeSway(i, i * .1, .4).X, ScopeSway(i, i * .1, .4).Y) < .8);
	const FAssistTuning T; OK(AimAssist(T, 1, 0, 3000, true, 0, .016).Yaw == 0); OK(AimAssist(T, 1, 0, 3000, false, 1, .016).Scale == 1); OK(AimAssist(T, 5, 0, 3000, true, 1, .016).Yaw == 0);
	for (double E = .01; E < 4; E += .05) { const FAssist A = AimAssist(T, E, -E / 2, 3000, true, 1, .5); OK(std::hypot(A.Yaw, A.Pitch) <= T.MaxPullDeg + 1e-9); OK(A.Yaw <= E); OK(A.Scale >= T.MinSlow && A.Scale <= 1); }
}
static void Air() {
	const FAirTuning T; FVec3 V; for (int i = 0; i < 600; ++i) V = FreefallVelocity(T, V, -70, 0, {1, 0}, 1 / 60.); OK(Near(V.Z, -5500, 1)); OK(Near(V.X, 900, 1));
	for (int i = 0; i < 600; ++i) V = FreefallVelocity(T, V, 0, 0, {1, 0}, 1 / 60.); OK(Near(V.X * .036, 80, .1)); OK(Near(V.Z, -3200, 1));
	// Dive to the last moment: the glider opens at 120 m and the landing is harmless.
	for (int Hz : {20, 30, 60, 144}) { double H = 45000, Head = 0; V = {0, 0, 0}; EAir M = EAir::Freefall; const double Dt = 1. / Hz; while (H > 0) { M = NextAir(T, M, false, H); if (M == EAir::Freefall) V = FreefallVelocity(T, V, -80, 0, {}, Dt); else { const auto G = GlideVelocity(T, V, Head, 0, 0, 0, Dt); V = G.Velocity; Head = G.Heading; } H += V.Z * Dt; OK(IsAirSpeedLegal(T, M, V)); } OK(M == EAir::Glide); OK(FallDamage(FFallTuning(), -V.Z) == 0); OK(Near(V.Z, -650, 1)); OK(ClassifyLanding(FFallTuning(), -V.Z) == ELanding::Soft); }
	OK(NextAir(T, EAir::Freefall, true, 30000) == EAir::Glide); OK(NextAir(T, EAir::Glide, true, 30000) == EAir::Freefall); OK(NextAir(T, EAir::Glide, true, 14000) == EAir::Glide); OK(NextAir(T, EAir::Freefall, false, 20000) == EAir::Freefall);
	OK(!IsAirSpeedLegal(T, EAir::Freefall, {0, 0, -9000})); OK(!IsAirSpeedLegal(T, EAir::Glide, {5000, 0, -100})); OK(!IsAirSpeedLegal(T, EAir::Glide, {NAN, 0, 0}));
	{ double Head = 0; FVec3 U{900, 0, -650}; for (int i = 0; i < 180; ++i) { const auto G = GlideVelocity(T, U, Head, 90, 0, 0, 1 / 60.); U = G.Velocity; Head = G.Heading; OK(std::fabs(G.Bank) <= T.GlideBankDeg); } OK(Near(Head, 90, 2)); OK(std::hypot(U.X, U.Y) < 901); for (int i = 0; i < 180; ++i) U = GlideVelocity(T, U, Head, Head, -1, 0, 1 / 60.).Velocity; OK(Near(U.Z, -300, 1)); }
}
static void Ledges() {
	const FLedgeTuning T; std::mt19937 R(5); std::uniform_real_distribution<float> U(0, 1); int Found = 0;
	for (int i = 0; i < 200; ++i) {   // random blocks: height, depth, slope, ceiling above and floor behind
		const float H = U(R) * 320, Depth = 5 + U(R) * 200, Ceil = H + U(R) * 400, Behind = U(R) * 300; const bool Air = U(R) < .5f, Run = U(R) < .5f, Player = U(R) < .3f;
		FLedgeProbe P; P.bWall = H > 30; P.bTop = true; P.Height = H; P.Thickness = Depth; P.bNoClimb = Player; P.TopZ = U(R) < .15f ? .4f : 1; P.bUpClear = P.bForwardClear = P.bStandClear = Ceil - H >= 176; P.bFarClear = P.bForwardClear && Behind < H;
		const ELedge K = PickLedge(T, P, Air, Run); if (K == ELedge::None) continue; ++Found;
		OK(H >= 50 && H <= 220); OK(Ceil - H >= 176); OK(P.TopZ >= .7f); if (K == ELedge::Mantle) OK(Air && !Player); else OK(H < 120 && Run);
		const FVec3 A{0, 0, 90}, B{90, 0, 90. + H}; const double S = LedgeSeconds(K, H); FVec3 Was = A; for (double t = 0; t <= S + .02; t += 1 / 60.) { const FVec3 X = LedgePath(A, B, t, S); OK(X.Z >= Was.Z - 1e-9); if (X.X > 20) OK(X.Z > A.Z + H * .9); Was = X; } OK(Length(Was - B) < 1e-6); }
	OK(Found > 10);
	FLedgeProbe Thin; Thin.bWall = Thin.bTop = true; Thin.Height = 180; Thin.Thickness = 20; Thin.bUpClear = true; Thin.bForwardClear = false; Thin.bStandClear = true; OK(PickLedge(T, Thin, true, true) == ELedge::None);   // room on the far side only, the way there is blocked
	float At = 0; const FLadder L; float S = 0; while (StepLadder(L, At, 1, false, 1 / 60.f) == ELadderExit::None) S += 1 / 60.f; OK(Near(S, 2.4, .05)); OK(StepLadder(L, At, -1, true, .01f) == ELadderExit::Jump); At = 1; OK(StepLadder(L, At, -1, false, 1) == ELadderExit::Bottom); At = 300; StepLadder(L, At, 50, false, .1f); OK(Near(At, 325));
}
static void Water() {
	const FWaterTuning T; OK(WaterState(T, 0, false) == EWater::Dry); OK(WaterState(T, 60, false) == EWater::Wading); OK(WaterState(T, 120, false) == EWater::Wading); OK(WaterState(T, 120, true) == EWater::Surface); OK(WaterState(T, 300, true) == EWater::Under);
	int Flips = 0; EWater W = EWater::Wading; for (int i = 0; i < 300; ++i) { const EWater N = WaterState(T, 120 + 9 * std::sin(i * .5), W >= EWater::Surface); Flips += N != W; W = N; } OK(Flips <= 1);   // waves at the shoreline do not flicker
	double Z = -400; FVec3 V{0, 0, -900}; for (int i = 0; i < 1200; ++i) { V = SwimVelocity(T, V, {}, false, -Z, {}, 1 / 60.); Z += V.Z / 60; } OK(Near(-Z, T.RideDepth, 8));
	V = {}; for (int i = 0; i < 300; ++i) V = SwimVelocity(T, V, {1, 0, 0}, true, 125, {}, 1 / 60.); OK(Near(V.X, 550, 1)); for (int i = 0; i < 300; ++i) V = SwimVelocity(T, V, {100, 0, 0}, false, 125, {-180, 0, 0}, 1 / 60.); OK(Near(V.X, 170, 1));
	FWaterMap M; M.Lakes = {{0, 0, 1000, 500, 300}}; M.Rivers = {{{{5000, 0, 900, 600}, {5000, 10000, 0, 1000}}, 200}};
	OK(M.Query(0, 0).Surface == 300); OK(M.Query(0, 600).Surface == 0); const FWaterHit R = M.Query(5000, 5000); OK(Near(R.Surface, 450)); OK(Near(R.Flow.Y, 200)); OK(M.Query(5000 + 380, 5000).Flow.Y < 60); OK(M.Query(6000, 5000).Surface == 0);
	OK(SplashStrength(100) == 0 && SplashStrength(5000) == 1); OK(WadeScale(T, 100) < WadeScale(T, 50));
}
static void Spectating() {
	OK(NextSpectate(ESpectate::Overhead, 1, false) == ESpectate::Follow); OK(NextSpectate(ESpectate::Overhead, 1, true) == ESpectate::Free); OK(NextSpectate(ESpectate::Free, 1, false) == ESpectate::Follow); OK(NextSpectate(ESpectate::Follow, -1, false) == ESpectate::Overhead);
	std::vector<FWatchable> A = {{1, 1, false}, {2, 1, true}, {3, 2, true}, {4, 2, true}}; auto L = WatchList(A, 1, 1); OK(L.size() == 1 && L[0] == 2); A[1].bAlive = false; L = WatchList(A, 1, 1); OK(L.size() == 2);
	OK(NextWatched(L, 2, 0, 4) == 4); OK(NextWatched(L, 2, 0, 99) == 3); OK(NextWatched(L, 3, 1, 0) == 4); OK(NextWatched(L, 4, 1, 0) == 3); OK(NextWatched(L, 3, 0, 4) == 3); OK(NextWatched({}, 3, 1, 4) == 0); OK(WatchList(A, 9, -1).size() == 2);
	FViewRecorder R; for (int i = 0; i < 600; ++i) R.Add(i / 30., {i * 10., 0, 0}, static_cast<float>(i % 360), 0); auto F = R.Take(599 / 30.); OK(F.size() >= 49 && F.size() <= 52); OK(F.front().Age <= 5.001f); double Last = -1; for (double t = 0; t < 5.2; t += .03) { const double X = PlayView(F, t).Eye.X; OK(X >= Last); Last = X; } OK(Near(Last, F.back().Eye.X)); OK(PlayView({}, 1).Yaw == 0);
}
/** Nothing solid between two points for a standing player, steps up to 45 cm allowed. */
static bool Blocked(const std::vector<FBox>& B, double X, double Y, double Foot, double Half) { for (const FBox& b : B) { if (b.bGlass) continue; const double Lo = b.Z - b.SZ / 2, Hi = b.Z + b.SZ / 2; if (Hi <= Foot + 45 || Lo >= Foot + 180) continue; if (std::fabs(X - b.X) < b.SX / 2 + Half && std::fabs(Y - b.Y) < b.SY / 2 + Half) return true; } return false; }
static double FloorAt(const std::vector<FBox>& B, double X, double Y, double Foot, double Half = 0) { double Best = -1e9; for (const FBox& b : B) { const double Hi = b.Z + b.SZ / 2; if (Hi <= Foot + 45 && Hi > Best && std::fabs(X - b.X) < b.SX / 2 + Half && std::fabs(Y - b.Y) < b.SY / 2 + Half) Best = Hi; } return Best; }
static void Buildings() {
	size_t Type = 0; for (const FBuildingType& T : BuildingTypes) for (uint32_t Seed = 1; Seed <= 6; ++Seed) {
		const FLayout L = BuildBuilding(T, Seed * 7919 + static_cast<uint32_t>(Type)), Same = BuildBuilding(T, Seed * 7919 + static_cast<uint32_t>(Type)); if (Seed == 6) ++Type;
		OK(L.Boxes.size() == Same.Boxes.size() && L.Boxes.back().X == Same.Boxes.back().X);
		OK(static_cast<int>(L.Chests.size()) == T.Chests && static_cast<int>(L.Loot.size()) == T.Loot);
		const auto All = Reachable(L); OK(std::count(All.begin(), All.end(), 0) == 0); if (T.W == 1) { OK(L.LadderLength == T.Floors * T.Storey); continue; }
		for (int i = 0; i < T.Doors; ++i) { const auto One = Reachable(L, i); OK(std::count(One.begin(), One.end(), 0) == 0); }   // any single entrance can be blocked
		for (const FDoorway& D : L.Doors) for (double t : {-60., 0., 60.}) OK(!Blocked(L.Boxes, D.X + (D.bAlongY ? t : 0), D.Y + (D.bAlongY ? 0 : t), D.Z, 34));
		for (const auto* S : {&L.Chests, &L.Loot}) for (const FSpot& P : *S) { OK(!Blocked(L.Boxes, P.X, P.Y, P.Z, 25)); OK(P.Z == 0 || std::fabs(FloorAt(L.Boxes, P.X, P.Y, P.Z) - P.Z) < 1); }
		// Walk every staircase to the top.
		const int Run = T.Storey >= 400 ? 2 : 1, Up = T.Floors - 1 + T.bRoof; for (int f = 0; f < Up; ++f) { const double X = ((f % 2 ? T.W - 1 : 0) - T.W / 2. + .5) * 400; double Foot = f * T.Storey; for (double Y = (.5 - T.D / 2.) * 400; Y < (Run + 1.5 - T.D / 2.) * 400; Y += 10) { for (int k = 0; k < 3; ++k) Foot = std::max(Foot, FloorAt(L.Boxes, X, Y, Foot, 30)); OK(!Blocked(L.Boxes, X, Y, Foot, 30)); } OK(Near(Foot, (f + 1) * T.Storey, 1)); } }
	size_t World = 0; int Crates = 0; for (const FBuildingSpot& S : WorldBuildings) { World += BuildBuilding(BuildingTypes[S.Type], static_cast<uint32_t>(S.X * 31 + S.Y)).Boxes.size(); Crates += BuildingTypes[S.Type].Chests; } std::printf("world: %zu boxes, %d crates\n", World, Crates); OK(World < 60000); OK(Crates > 200);
	std::vector<FBox> M = {{0, 0, 0, 10, 5, 5}, {10, 0, 0, 10, 5, 5}, {20, 0, 0, 10, 5, 5}, {40, 0, 0, 10, 5, 5}}; MergeBoxes(M); OK(M.size() == 2);
}
static void Underground() {
	const FTunnels T = BuildTunnels(); const double Z = -TunnelDepth; auto Walk = [&](double X, double Y, double X2, double Y2, double& Foot) { const double L = std::hypot(X2 - X, Y2 - Y); for (double d = 0; d <= L; d += 15) { const double PX = X + (X2 - X) * d / L, PY = Y + (Y2 - Y) * d / L; for (int k = 0; k < 3; ++k) Foot = FloorAt(T.Boxes, PX, PY, Foot, 30); OK(Foot > Z - 1); OK(!Blocked(T.Boxes, PX, PY, Foot, 30)); } };
	for (const FTunnelLink& L : TunnelLinks) { double Foot = Z; Walk(TunnelNodes[L.A].X, TunnelNodes[L.A].Y, TunnelNodes[L.B].X, TunnelNodes[L.B].Y, Foot); OK(Near(Foot, Z, 1)); }
	for (const FTunnelEntrance& E : TunnelEntrances) { const FRect R = RampRect(E); const FTunnelNode& N = TunnelNodes[E.Node]; double Foot = Z; const double EX = E.Way == 0 ? R.X1 - 20 : E.Way == 1 ? R.X0 + 20 : N.X + E.Offset, EY = E.Way == 2 ? R.Y1 - 20 : E.Way == 3 ? R.Y0 + 20 : N.Y + E.Offset; Walk(E.Way < 2 ? N.X : N.X + E.Offset, E.Way < 2 ? N.Y + E.Offset : N.Y, EX, EY, Foot); OK(Near(Foot, 0, 1)); }
	double Area = 0; const auto G = CutHoles({-125000, -125000, 125000, 125000}, T.GroundHoles); for (const FRect& R : G) Area += (R.X1 - R.X0) * (R.Y1 - R.Y0); double Holes = 0; for (const FRect& R : T.GroundHoles) Holes += (R.X1 - R.X0) * (R.Y1 - R.Y0); OK(Near(Area, 250000. * 250000. - Holes, 1));
	for (size_t i = 0; i < G.size(); ++i) for (size_t j = 0; j < i; ++j) OK(std::min(G[i].X1, G[j].X1) <= std::max(G[i].X0, G[j].X0) + 1e-6 || std::min(G[i].Y1, G[j].Y1) <= std::max(G[i].Y0, G[j].Y0) + 1e-6);
	// No building stands on a tunnel entrance.
	for (const FBuildingSpot& S : WorldBuildings) { const auto& B = BuildingTypes[S.Type]; double W = B.W * 200., D = B.D * 200.; if (S.Yaw % 180) std::swap(W, D); for (const FRect& R : T.GroundHoles) OK(S.X + W < R.X0 || S.X - W > R.X1 || S.Y + D < R.Y0 || S.Y - D > R.Y1); }
}
static void SkyAndMap() {
	for (uint32_t Seed : {1u, 77u, 123456u}) {
		OK(WeatherBlock(Seed, 0) == EWeather::Clear); double Was = HourAt(Seed, 0); OK(Was >= 8 && Was <= 14); OK(Near(HourAt(Seed, DaySeconds), Was, 1e-6));
		FWeather P = WeatherAt(Seed, 0); for (double t = 0; t < 3600; t += .25) { const FWeather W = WeatherAt(Seed, t); for (float D : {W.Cloud - P.Cloud, W.Rain - P.Rain, W.Fog - P.Fog, W.Sand - P.Sand, W.Wet - P.Wet}) OK(std::fabs(D) < .01f); OK(Visibility(W) >= MinVisibility); const double F = LightningFlash(Seed, t, W.Lightning); OK(F >= 0 && F <= 1 && (F == 0 || W.Lightning >= .5f)); P = W; } }
	OK(IsNightHour(23) && !IsNightHour(12)); OK(SunHeight(12) > 60 && SunHeight(0) < -60); OK(Daylight(12) == 1 && Daylight(0) == 0); int Seen[6] = {}; for (int i = 1; i < 500; ++i) ++Seen[static_cast<int>(WeatherBlock(9, i))]; for (int n : Seen) OK(n > 5);
	for (double Yaw : {0., 90., 217.}) { FMapView V; V.Yaw = Yaw; V.Width = 40000; V.X = 5000; const FPoint2 M = V.ToMap(12000, -3000), B = V.ToWorld(M.X, M.Y); OK(Near(B.X, 12000) && Near(B.Y, -3000)); }
	{ FMapView V; OK(V.ToMap(0, -50000).Y < .5); const FPoint2 A = V.ToWorld(.6, .4); V.Zoom(.5, .6, .4); const FPoint2 B = V.ToWorld(.6, .4); OK(Near(A.X, B.X) && Near(A.Y, B.Y)); V.Zoom(100, .5, .5); OK(V.Width == WorldWidth && V.X == 0); V.Yaw = 0 + 90; V.X = V.Y = 0; OK(V.ToMap(1000, 0).Y < .5 && Near(V.ToMap(1000, 0).X, .5)); }   // turned to face east: east is up
	OK(Near(Compass(0), 90) && Near(Compass(-90), 0) && Near(Compass(90), 180)); OK(Near(TurnTo(350, 10), 20) && Near(TurnTo(10, 350), -20));
	OK(!IsMarkerValid(NAN, 0, 0) && !IsMarkerValid(1e9, 0, 0) && !IsMarkerValid(0, 0, 3) && !IsMarkerValid(0, 0, -1) && IsMarkerValid(100, 100, 1));
	FMarkers M; for (int i = 0; i < 1000; ++i) M.Set({i % 4, i * 1., 0, i + 20., static_cast<EMarker>(i % 3)}, i); OK(M.List.size() <= 12); M.Clear(1); for (const auto& m : M.List) OK(m.Player != 1); M.Expire(1e9); OK(M.List.empty());
	FTokenBucket Spam(3, .5); int Sent = 0; for (int i = 0; i < 1000; ++i) Sent += Spam.Take(i * .01); OK(Sent <= 8);
	const auto A = Scatter(5, 1), B = Scatter(5, 1), Few = Scatter(5, .2); OK(A.size() == B.size() && A.size() > 1500 && Few.size() < A.size() / 3); int Biomes[6] = {}; for (const FPlant& p : A) { ++Biomes[static_cast<int>(p.Biome)]; OK(RoadDistance(p.X, p.Y) > 900 && !IsWaterAt(p.X, p.Y)); } for (int n : Biomes) OK(n > 10); std::printf("scatter: %zu plants\n", A.size());
}
static void Interactables() {
	FHoldCheck H; OK(!H.End(1, 10, 3)); H.Begin(1, 10); OK(!H.End(1, 11, 3)); H.Begin(1, 10); OK(!H.End(2, 14, 3)); H.Begin(1, 10); OK(H.End(1, 13, 3)); OK(!H.End(1, 20, 3));
	// Twenty players at one door: it always ends in a clear state, and swings away from the user.
	FDoorRules D; for (int i = 0; i < 20; ++i) OK(D.Use(i % 2 == 0, false, i * .01)); OK(D.State == EDoor::Closed); D.Use(true, false, 0); OK(D.State == EDoor::Back); OK(!D.AutoClose(5, 8, false)); OK(!D.AutoClose(9, 8, true)); OK(D.AutoClose(9, 8, false)); D.bLocked = true; OK(!D.Use(true, false, 0)); OK(D.Use(true, true, 0) && !D.bLocked); OK(!D.Damage(NAN) && !D.Damage(100) && D.Damage(60) && D.State == EDoor::Gone && !D.Use(true, true, 0));
	std::mt19937 R(3); FLift L; L.Stops = 12; double Now = 0; std::vector<double> Asked(12, -1); int Trips = 0; double Was = 0;
	for (int i = 0; i < 60000; ++i) { Now += .05; if (i < 50000 && R() % 10 == 0) { const int S = static_cast<int>(R() % 12); if (!(L.At == S && L.To == S) && Asked[static_cast<size_t>(S)] < 0) Asked[static_cast<size_t>(S)] = Now; L.Call(S); } Trips += L.Step(Now); if (L.To == L.At) { Asked[static_cast<size_t>(L.At)] = -1; } const double Z = L.Height(Now); OK(std::fabs(Z - Was) < 45 && Z >= 0 && Z <= 3300); Was = Z; for (double A : Asked) OK(A < 0 || Now - A < 120); }
	OK(Trips > 200 && L.Calls == 0 && !L.IsMoving(Now)); OK(!L.Call(-1) && !L.Call(12));
	for (uint32_t S = 1; S < 200; ++S) { FDials P; P.Reset(S); int n = 0; for (int d = 0; d < 3; ++d) while (P.Now[static_cast<size_t>(d)] != P.Answer[static_cast<size_t>(d)]) { P.Turn(d); ++n; } OK(P.bSolved && n >= 3 && n <= 21 && !P.Turn(0)); }
}
static void Driving() {
	for (int v = 0; v < 4; ++v) { const FVehicleTuning& T = VehicleTuning(static_cast<EVehicle>(v)); FVehicleState S; for (int i = 0; i < 1800; ++i) { StepVehicle(T, S, {1, 0, false, 1 / 60.f}, 1, true); OK(ForwardSpeed(S) <= T.MaxSpeed + 1); } OK(ForwardSpeed(S) > T.MaxSpeed * .95); int n = 0; while (ForwardSpeed(S) > 1 && n < 600) { StepVehicle(T, S, {-1, 0, false, 1 / 60.f}, 1, true); ++n; } OK(n < (T.bBoat ? 260 : 120));
		for (int i = 0; i < 600; ++i) StepVehicle(T, S, {1, 1, i % 100 < 30, 1 / 60.f}, 1, true); OK(std::isfinite(S.X) && std::hypot(S.VX, S.VY) <= T.MaxSpeed + 1); }
	// Ten drivers, 150 ms round trip, 5 percent loss with every input sent three times: after the correction the client is where the server is.
	std::mt19937 R(9); std::uniform_real_distribution<float> U(-1, 1);
	for (int Car = 0; Car < 10; ++Car) {
		const FVehicleTuning& T = VehicleTuning(static_cast<EVehicle>(Car % 4)); FVehicleState Server, Client; FVehiclePrediction P; std::deque<std::pair<int, std::vector<FVehicleInput>>> Up; std::deque<std::pair<int, std::pair<FVehicleState, uint32_t>>> Down; uint32_t Done = 0; FTimeBank Bank; float Th = 1, St = 0; double Worst = 0; std::vector<FVehicleInput> Last;
		for (int i = 0; i < 3000; ++i) { if (i % 40 == 0) { Th = U(R); St = U(R); } const FVehicleInput In{Th, St, false, 1 / 60.f, static_cast<uint32_t>(i + 1)}; StepVehicle(T, Client, In, 1, true); P.Sent(In); Last.push_back(In); if (Last.size() > 3) Last.erase(Last.begin()); if (R() % 20) Up.push_back({i + 5, Last});
			Bank.Tick(i / 60.); while (!Up.empty() && Up.front().first <= i) { for (const FVehicleInput& I : Up.front().second) if (I.Seq > Done && IsInputValid(I) && Bank.Spend(I.Dt)) { StepVehicle(T, Server, I, 1, true); Done = I.Seq; } Up.pop_front(); if (R() % 20) Down.push_back({i + 4, {Server, Done}}); }
			while (!Down.empty() && Down.front().first <= i) { const FVehicleState Fixed = P.Replay(Down.front().second.first, Down.front().second.second, [&](FVehicleState& S, const FVehicleInput& I) { StepVehicle(T, S, I, 1, true); }); Worst = std::max(Worst, std::hypot(Fixed.X - Client.X, Fixed.Y - Client.Y)); Client = Fixed; Down.pop_front(); } }
		OK(Worst < 60); }
	FTimeBank B; B.Tick(0); int n = 0; for (int i = 0; i < 600; ++i) { B.Tick(i / 60.); for (int k = 0; k < 5; ++k) n += B.Spend(1 / 60.); } OK(n <= 600 + 16); OK(!IsInputValid({2, 0, false, .01f}) && !IsInputValid({1, NAN, false, .01f}) && !IsInputValid({1, 0, false, 1}));
	OK(RunOverDamage(300) == 0 && RunOverDamage(1e6) == 80 && RamDamage(1e6) == 400); std::vector<int> S = {0, 0}; OK(FindSeat(S) == 0); S[0] = 7; OK(FindSeat(S, 0) == 1 && SwapSeat(S, 7, 1) && S[0] == 0 && !SwapSeat(S, 7, 1) && !SwapSeat(S, 7, 9) && !SwapSeat(S, 8, 0)); OK(EngineScale(0, 900) == 0 && EngineScale(100, 900) < 1);
}
#include "p09.inc"
#include "p10.inc"
#include "p11.inc"
#include "p12.inc"
#include "p13.inc"
#include "p14.inc"
#include "p15.inc"
#include "p16.inc"
#include "p17.inc"
#include "p21.inc"
#include "p24.inc"
int main() {
	Phase09(); Phase10(); Phase11(); Phase12(); Phase13(); Phase14(); Phase15(); Phase16(); Phase17(); Phase21(); Phase24();
	Interactables(); Driving(); SkyAndMap(); Buildings(); Underground(); Camera(); Air(); Ledges(); Water(); Spectating();
	 Damage(); Weapon(); Hitboxes(); Explosives(); Melee(); Lag(); Inv(); Build(); Match(); Net(); Ground(); Slide(); Falling(); Latency(); Input(); Dev(); Locomotion(); Actions(); Looks(); Privacy(); std::printf("%d checks, %d failed\n", Checks, Fails); return Fails != 0; }
