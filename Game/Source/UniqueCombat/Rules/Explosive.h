// UNIQUE COMBAT - Phase 08. Engine-free rules for thrown things, rockets and explosions.
#pragma once
#include "Rules/LagComp.h"
#include "Rules/VecMath.h"
#include <cstdint>
#include <vector>
namespace UCRules {
/** Players have 100 health and 100 shield. Nothing thrown or fired may remove both at once. */
constexpr float MaxBlastToPlayer = 150.f;
struct FBlast { float Damage = 100, Inner = 150, Outer = 500, Structure = 1, Self = 0.6f, Knock = 700, KnockMax = 1300; };
/** Exposure 0 to 1: the share of rays that reached the body. Behind a full wall: nothing. */
inline float BlastDamage(const FBlast& B, float Distance, float Exposure, bool bSelf)
{
	if (!std::isfinite(Distance) || Distance < 0 || Distance >= B.Outer || Exposure <= 0) return 0;
	const float A = Distance <= B.Inner ? 1.f : 1.f - (Distance - B.Inner) / std::max(1.f, B.Outer - B.Inner);
	return std::min(MaxBlastToPlayer, B.Damage * (0.25f + 0.75f * A) * std::min(1.f, Exposure) * (bSelf ? B.Self : 1.f));
}
/** Push away from the blast, always a little upward, limited so nobody is thrown across the map. */
inline FVec3 BlastPush(const FBlast& B, const FVec3& From, const FVec3& Body, float Exposure)
{
	const FVec3 D = Body - From; const double L = Length(D); if (L >= B.Outer || Exposure <= 0) return {};
	FVec3 N = L > 1 ? D * (1 / L) : FVec3{0, 0, 1}; N.Z = std::max(N.Z, 0.35); N = Normal(N);
	return N * std::min<double>(B.KnockMax, B.Knock * (1 - 0.6 * L / B.Outer) * Exposure);
}

// ---- Flight
struct FFlight { float Gravity = 980, Drag = 0, Bounce = 0, Slide = 0.6f; };
/** Fixed steps only: every machine then draws the same arc. */
constexpr double FlightStep = 1.0 / 60.0;
inline void StepFlight(const FFlight& F, FVec3& P, FVec3& V, double Dt)
{
	const FVec3 Was = V; V.Z -= F.Gravity * Dt; V = V * std::max(0.0, 1 - F.Drag * Dt); P = P + (Was + V) * (Dt / 2);
}
/** Returns false when it comes to rest. */
inline bool BounceOff(const FFlight& F, FVec3& V, const FVec3& N)
{
	const double Into = Dot(V, N); if (Into >= 0) return true;
	const FVec3 Along = V - N * Into; V = Along * F.Slide - N * (Into * F.Bounce);
	return Length(V) > 60;
}
/** Points for the preview line; Hit(A, B) returns true when something is in the way. */
template <class FHit> std::vector<FVec3> PreviewArc(const FFlight& F, FVec3 P, FVec3 V, double Seconds, FHit&& Hit)
{
	std::vector<FVec3> Out{P}; for (int i = 1; i * FlightStep <= Seconds; ++i) { const FVec3 A = P; StepFlight(F, P, V, FlightStep); if (i % 4 == 0 || Hit(A, P)) Out.push_back(P); if (Hit(A, P)) break; } return Out;
}

// ---- Throwables. Original names and looks: Docs/art/weapon_briefs.md.
enum class EThrow : uint8_t { Frag, Impulse, Smoke, Flash, Snare, Mine, Remote, Count };
struct FThrowable { int32_t Id; const char* Name; EThrow Kind; float Fuse; float Speed; FFlight Flight; FBlast Blast; float Seconds; int32_t Stack; bool bCook; float LootWeight; };
inline const std::vector<FThrowable>& Throwables()
{
	static const std::vector<FThrowable> T = {
		{70, "Cinder Pod", EThrow::Frag, 3.2f, 1900, {980, 0, .35f, .6f}, {105, 180, 560, 1.5f, .7f, 650, 1100}, 0, 6, true, 6},
		{71, "Shover", EThrow::Impulse, 0.f, 1900, {980, 0, 0, 0}, {0, 200, 520, 0, 1, 1500, 1500}, 0, 6, false, 5},          // bursts on contact
		{72, "Veil Canister", EThrow::Smoke, 1.2f, 1700, {980, 0, .25f, .5f}, {0, 0, 520, 0, 0, 0, 0}, 14, 4, false, 5},
		{73, "Dazzler", EThrow::Flash, 1.6f, 1900, {980, 0, .4f, .6f}, {0, 0, 1600, 0, 0, 0, 0}, 2.6f, 4, false, 4},
		{74, "Bramble Trap", EThrow::Snare, 0.6f, 1100, {980, 0, .1f, .2f}, {15, 220, 260, 0, 0, 0, 0}, 1.6f, 3, false, 3},    // waits, then holds whoever steps in
		{75, "Tick Mine", EThrow::Mine, 1.0f, 800, {980, 0, 0, 0}, {95, 180, 420, 2, .8f, 600, 1000}, 0, 3, false, 3},
		{76, "Caller Charge", EThrow::Remote, 0.5f, 1300, {980, 0, 0, 0}, {95, 220, 520, 5, .8f, 700, 1200}, 0, 4, false, 3}};
	return T;
}
inline const FThrowable* FindThrowable(int32_t Id) { for (const FThrowable& T : Throwables()) if (T.Id == Id) return &T; return nullptr; }
/** Fuse left after holding it. Held to the end it goes off in the hand. */
inline float CookedFuse(const FThrowable& T, double Held) { return T.bCook ? std::max(0.f, T.Fuse - static_cast<float>(std::max(0.0, Held))) : T.Fuse; }

// ---- Smoke and flash
struct FSphere { FVec3 At; double R = 0; };
inline bool SegmentHitsSphere(const FVec3& A, const FVec3& B, const FSphere& S) { const FVec3 D = B - A; const double LL = Dot(D, D), T = LL > 0 ? std::clamp(Dot(S.At - A, D) / LL, 0.0, 1.0) : 0; return Length(A + D * T - S.At) < S.R; }
/** 0 to 1. Looking away helps a lot; behind a wall there is nothing. */
inline float FlashStrength(double Distance, double Radius, double LookDot, bool bSeen) { if (!bSeen || Distance >= Radius) return 0; const double Near = 1 - Distance / Radius, Look = std::clamp((LookDot + 0.3) / 1.0, 0.15, 1.0); return static_cast<float>(std::min(1.0, (0.35 + Near) * Look)); }
}
