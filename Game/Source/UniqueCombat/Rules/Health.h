// UNIQUE COMBAT - Phase 10. Engine-free damage execution, consumables, downed/revive, assists, kill feed and hit indicators.
// AUTHORITY ROLE: SERVER computes every number. Clients receive the result (FHitReport) for feedback only.
#pragma once
#include "Rules/Inventory.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <map>
#include <string>
#include <vector>
namespace UCRules {
enum class EDamageKind : uint8_t { Bullet, Explosion, Melee, Fall, Storm, Vehicle, Environment, Count };
enum class EBodyRegion : uint8_t { Head, Torso, Limb, Count };
/** Gameplay tags in the taxonomy (Docs/design/gameplay_tags.md) as bits, so the execution is testable without the engine. */
enum EStateTag : uint32_t { TagInvulnerable = 1, TagSpawnProtected = 2, TagDowned = 4, TagUsingItem = 8, TagEliminated = 16 };
struct FExecutionInput
{
	float Base = 0; EDamageKind Kind = EDamageKind::Bullet; EBodyRegion Region = EBodyRegion::Torso; float DistanceCm = 0;
	float FalloffStartCm = 0, FalloffEndCm = 0, FalloffMin = 1; ERarity Rarity = ERarity::Common; uint32_t TargetTags = 0;
	float Health = 100, MaxHealth = 100, Shield = 0, MaxShield = 100; bool bBypassShield = false; bool bTeammate = false;
};
struct FHitReport { float Applied = 0, ToShield = 0, ToHealth = 0; bool bShieldBroke = false, bEliminated = false, bDowned = false, bHeadshot = false, bBlocked = false; float NewHealth = 0, NewShield = 0; };
inline float RegionMultiplier(EBodyRegion R) { return R == EBodyRegion::Head ? 2.0f : R == EBodyRegion::Limb ? 0.75f : 1.0f; }
inline float KindMultiplier(EDamageKind K) { return K == EDamageKind::Melee ? 1.0f : K == EDamageKind::Explosion ? 1.0f : 1.0f; }
/** Higher rarity gives a small bonus, never more than 10% at the top. Only for bullets and melee. */
inline float RarityMultiplier(ERarity R) { return 1.0f + 0.025f * std::min<int>((int)R, 4); }
inline float DistanceMultiplier(float D, float Start, float End, float Min)
{
	if (End <= Start || D <= Start) return 1.f; if (D >= End) return Min; return 1.f + (Min - 1.f) * ((D - Start) / (End - Start));
}
/** The single place damage numbers are made. Order: tags, then multipliers, then shield, then health. Storm and Fall bypass shield by default. */
inline FHitReport Execute(const FExecutionInput& In)
{
	FHitReport R; R.NewHealth = In.Health; R.NewShield = In.Shield; R.bHeadshot = In.Region == EBodyRegion::Head && In.Kind == EDamageKind::Bullet;
	if (!(In.Base > 0) || !std::isfinite(In.Base) || In.Health <= 0 || (In.TargetTags & TagEliminated)) { R.bBlocked = true; return R; }
	if (In.TargetTags & (TagInvulnerable | TagSpawnProtected)) { R.bBlocked = true; return R; }
	if (In.bTeammate && In.Kind != EDamageKind::Explosion) { R.bBlocked = true; return R; }   // no friendly fire except your own splash is handled by the caller
	float D = In.Base;
	if (In.Kind == EDamageKind::Bullet) D *= RegionMultiplier(In.Region) * DistanceMultiplier(In.DistanceCm, In.FalloffStartCm, In.FalloffEndCm, In.FalloffMin) * RarityMultiplier(In.Rarity);
	else if (In.Kind == EDamageKind::Melee) D *= RarityMultiplier(In.Rarity);
	D *= KindMultiplier(In.Kind); R.Applied = D;
	const bool bBypass = In.bBypassShield || In.Kind == EDamageKind::Storm || In.Kind == EDamageKind::Fall;
	float Rest = D;
	if (!bBypass && In.Shield > 0) { R.ToShield = std::min(In.Shield, Rest); Rest -= R.ToShield; R.NewShield = In.Shield - R.ToShield; R.bShieldBroke = R.NewShield <= 0 && R.ToShield > 0; }
	R.ToHealth = std::min(In.Health, Rest); R.NewHealth = In.Health - R.ToHealth;
	if (R.NewHealth <= 0) { R.NewHealth = 0; R.bEliminated = true; }
	return R;
}

// ---- consumables ---------------------------------------------------------------------------------
struct FConsumable { int32_t ItemId = 0; float Seconds = 3; float Health = 0, Shield = 0, HealthCap = 100, ShieldCap = 100; float HotTotal = 0, HotSeconds = 0; };   // HoT: HotTotal health over HotSeconds
inline const std::vector<FConsumable>& Consumables()
{
	static const std::vector<FConsumable> T = {{90, 4, 15, 0, 75, 100}, {91, 8, 100, 0, 100, 100}, {92, 3, 0, 25, 100, 50}, {93, 5, 0, 50, 100, 100}, {94, 2, 0, 25, 100, 100}, {95, 2.5f, 0, 0, 100, 100, 40, 8}};   // ids 90-95: bandage (to 75), med kit, small shield (to 50), big shield, shield tonic, Aurelia Tonic (heals over time)
	return T;
}
inline const FConsumable* FindConsumable(int32_t Id) { for (const auto& C : Consumables()) if (C.ItemId == Id) return &C; return nullptr; }
struct FUseState
{
	bool bActive = false; int32_t Item = 0; double Start = 0, End = 0; bool bConsumed = false;
	double HotEnd = 0, HotNext = 0; float HotPerTick = 0;
};
enum class EUseResult : uint8_t { Started, AlreadyUsing, NoSuchItem, AtCap, Downed, Done, Cancelled, NotActive };
/** Starting spends the item (no refund when interrupted). Server timers decide completion, never the client. */
inline EUseResult BeginUse(FUseState& U, int32_t ItemId, float Health, float Shield, uint32_t Tags, double Now)
{
	const FConsumable* C = FindConsumable(ItemId);
	if (!C) return EUseResult::NoSuchItem; if (U.bActive) return EUseResult::AlreadyUsing; if (Tags & (TagDowned | TagEliminated)) return EUseResult::Downed;
	const bool bUseful = (C->Health > 0 && Health < C->HealthCap) || (C->Shield > 0 && Shield < C->ShieldCap) || (C->HotTotal > 0 && Health < C->HealthCap);
	if (!bUseful) return EUseResult::AtCap;
	U.bActive = true; U.Item = ItemId; U.Start = Now; U.End = Now + C->Seconds; U.bConsumed = true; return EUseResult::Started;
}
inline EUseResult CancelUse(FUseState& U) { if (!U.bActive) return EUseResult::NotActive; U.bActive = false; return EUseResult::Cancelled; }   // item stays spent
/** Call when the timer fires. Applies the instant part and arms the heal-over-time. */
inline EUseResult FinishUse(FUseState& U, float& Health, float& Shield, double Now)
{
	if (!U.bActive || Now + 1e-9 < U.End) return EUseResult::NotActive;
	const FConsumable* C = FindConsumable(U.Item); U.bActive = false; if (!C) return EUseResult::NoSuchItem;
	Health = std::max(Health, std::min(C->HealthCap, Health + C->Health)); Shield = std::max(Shield, std::min(C->ShieldCap, Shield + C->Shield));
	if (C->HotTotal > 0 && C->HotSeconds > 0) { U.HotEnd = Now + C->HotSeconds; U.HotNext = Now + 1; U.HotPerTick = C->HotTotal / C->HotSeconds; }
	return EUseResult::Done;
}
/** Heal-over-time ticks once a second until the end; stops at the cap or at elimination. */
inline float TickHot(FUseState& U, float& Health, float Cap, double Now)
{
	float Total = 0; while (U.HotEnd > 0 && Now + 1e-9 >= U.HotNext && U.HotNext <= U.HotEnd + 1e-9) { const float G = std::min(U.HotPerTick, Cap - Health); if (G > 0) { Health += G; Total += G; } U.HotNext += 1; }
	if (U.HotNext > U.HotEnd + 1e-9) U.HotEnd = 0; return Total;
}

// ---- downed and revive ----------------------------------------------------------------------------
enum class ELife : uint8_t { Alive, Downed, Eliminated };
struct FDownedRules { float BleedSeconds = 60, DownedHealth = 100, ReviveSeconds = 5, ReviveRangeCm = 250, ReviveHealth = 30; };
struct FLifeState
{
	ELife Life = ELife::Alive; float Health = 100; double ReviveProgress = 0; int32_t Reviver = -1; bool bRespawnToken = false;
};
/** Damage that would eliminate a player in a team mode downs them first. Solo modes skip the downed state. */
inline ELife OnLethal(FLifeState& S, bool bTeamMode, const FDownedRules& Rules = {})
{
	if (S.Life != ELife::Alive) return S.Life;
	if (!bTeamMode) { S.Life = ELife::Eliminated; S.Health = 0; return S.Life; }
	S.Life = ELife::Downed; S.Health = Rules.DownedHealth; S.ReviveProgress = 0; S.Reviver = -1; return S.Life;
}
inline void TickBleed(FLifeState& S, double Dt, const FDownedRules& Rules = {})
{
	if (S.Life != ELife::Downed) return; S.Health -= (float)(Rules.DownedHealth / Rules.BleedSeconds * Dt);
	if (S.Health <= 0) { S.Health = 0; S.Life = ELife::Eliminated; }
}
/** One reviver at a time. Leaving range or letting go resets the hold. Returns true on the tick the player gets up. */
inline bool TickRevive(FLifeState& S, int32_t Who, double DistanceCm, bool bHolding, bool bReviverAlive, double Dt, const FDownedRules& Rules = {})
{
	if (S.Life != ELife::Downed) return false;
	const bool bValid = bHolding && bReviverAlive && DistanceCm >= 0 && DistanceCm <= Rules.ReviveRangeCm;
	if (S.Reviver >= 0 && S.Reviver != Who) return false;   // someone else is already reviving
	if (!bValid) { if (S.Reviver == Who) { S.Reviver = -1; S.ReviveProgress = 0; } return false; }
	S.Reviver = Who; S.ReviveProgress += Dt;
	if (S.ReviveProgress + 1e-9 >= Rules.ReviveSeconds) { S.Life = ELife::Alive; S.Health = Rules.ReviveHealth; S.ReviveProgress = 0; S.Reviver = -1; return true; }
	return false;
}
/** Enemy finishing a downed player takes a short hold and removes the player for good. */
inline bool Finish(FLifeState& S) { if (S.Life != ELife::Downed) return false; S.Life = ELife::Eliminated; S.Health = 0; return true; }
/** A team is out when no member is Alive. Downed teammates count as out only if nobody can revive them. */
inline bool TeamWiped(const std::vector<ELife>& Members) { for (ELife L : Members) if (L == ELife::Alive) return false; return true; }
/** The respawn-token hook: returns true when the team may buy back this player (a game mode may refuse). */
inline bool MayRespawn(const FLifeState& S, bool bTeamHasToken, bool bTeamAlive) { return S.Life == ELife::Eliminated && bTeamHasToken && bTeamAlive; }

// ---- assists and the kill feed ---------------------------------------------------------------------
struct FDamageEvent { int32_t Attacker = -1; float Amount = 0; double At = 0; };
/** Attackers with at least MinDamage inside the last Window seconds, except the killer. */
inline std::vector<int32_t> Assists(const std::vector<FDamageEvent>& Log, int32_t Killer, double Now, float MinDamage = 30, double Window = 10)
{
	std::map<int32_t, float> Sum; for (const auto& E : Log) if (E.Attacker >= 0 && E.Attacker != Killer && Now - E.At <= Window && E.At <= Now) Sum[E.Attacker] += E.Amount;
	std::vector<int32_t> Out; for (const auto& [Who, D] : Sum) if (D >= MinDamage) Out.push_back(Who); return Out;
}
struct FKillFeedEntry { int32_t Killer = -1, Victim = 0; int32_t ItemId = 0; bool bHeadshot = false, bLongRange = false, bEnvironment = false, bAssist = false, bDown = false; };
inline FKillFeedEntry MakeFeed(int32_t Killer, int32_t Victim, int32_t Item, bool bHead, float DistanceCm, bool bEnv, bool bAssist = false) { FKillFeedEntry E; E.Killer = bEnv ? -1 : Killer; E.Victim = Victim; E.ItemId = Item; E.bHeadshot = bHead; E.bLongRange = DistanceCm >= 10000.f; E.bEnvironment = bEnv; E.bAssist = bAssist; return E; }
/** Credit goes to the last player who damaged the victim in the last 10 s when the environment finishes them. */
inline int32_t EnvironmentCredit(const std::vector<FDamageEvent>& Log, double Now, double Window = 10) { int32_t Who = -1; double Latest = -1; for (const auto& E : Log) if (E.Attacker >= 0 && Now - E.At <= Window && E.At > Latest) { Latest = E.At; Who = E.Attacker; } return Who; }
/** Boosting hook: the same killer taking the same victim again and again in a short span. Only flags; a human reviews it. */
struct FBoostWatch { std::map<std::pair<int32_t, int32_t>, std::vector<double>> Kills;
	bool Record(int32_t Killer, int32_t Victim, double Now, int32_t Limit = 3, double Window = 600) { auto& V = Kills[{Killer, Victim}]; V.push_back(Now); V.erase(std::remove_if(V.begin(), V.end(), [&](double T) { return Now - T > Window; }), V.end()); return (int32_t)V.size() >= Limit; } };

// ---- indicators --------------------------------------------------------------------------------------
/** 0 = ahead, 2 = right, 4 = behind, 6 = left (clockwise, 8 sectors). Angles in degrees, yaw increases clockwise. */
inline int32_t IndicatorSector(double ViewYawDeg, double SourceDx, double SourceDy)
{
	if (!std::isfinite(SourceDx + SourceDy) || (SourceDx == 0 && SourceDy == 0)) return 0;
	double A = std::atan2(SourceDy, SourceDx) * 180.0 / 3.14159265358979323846 - ViewYawDeg; A = std::fmod(A, 360.0); if (A < 0) A += 360.0;
	return (int32_t)std::floor((A + 22.5) / 45.0) % 8;
}
/** Low-health feedback strength 0..1: starts at 35 hp, full at 10. Reduced when the player turns flashing down. */
inline float LowHealthIntensity(float Health, bool bReduceFlashing) { const float T = std::clamp((35.f - Health) / 25.f, 0.f, 1.f); return bReduceFlashing ? T * 0.5f : T; }
}
