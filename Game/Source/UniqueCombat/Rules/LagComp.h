// UNIQUE COMBAT - Phase 08/14. Server-side position history for lag compensation (engine-free).
#pragma once
#include "Rules/VecMath.h"
#include <array>
#include <cstddef>
#include <cstdint>
namespace UCRules {
/** Fixed ring buffer. 32 samples at 30 Hz is over one second of history. */
class FPositionHistory
{
public:
	static constexpr std::size_t Cap = 32;
	void Add(double Time, const FVec3& P) { if (Count && Time <= At(Count - 1).T) return; Buf[(Head + Count) % Cap] = {Time, P}; if (Count < Cap) ++Count; else Head = (Head + 1) % Cap; }
	/** Position at Time, never further back than MaxRewind from Now and never in the future. False when empty. */
	bool Sample(double Time, double Now, double MaxRewind, FVec3& Out) const
	{
		if (!Count) return false;
		const double T = std::clamp(Time, Now - MaxRewind, Now);
		if (T <= At(0).T) { Out = At(0).P; return true; }
		for (std::size_t i = 1; i < Count; ++i)
		{
			const S& A = At(i - 1); const S& B = At(i);
			if (T <= B.T) { const double K = (T - A.T) / (B.T - A.T); Out = {A.P.X + (B.P.X - A.P.X) * K, A.P.Y + (B.P.Y - A.P.Y) * K, A.P.Z + (B.P.Z - A.P.Z) * K}; return true; }
		}
		Out = At(Count - 1).P; return true;
	}
	std::size_t Num() const { return Count; }
private:
	struct S { double T = 0; FVec3 P; };
	const S& At(std::size_t i) const { return Buf[(Head + i) % Cap]; }
	std::array<S, Cap> Buf{}; std::size_t Head = 0, Count = 0;
};

// ---- Hitboxes
enum class EHitZone : uint8_t { Body, Head, Limb };
struct FHitCapsule { FVec3 A, B; double R = 0; EHitZone Zone = EHitZone::Body; };
/** Head, chest, hips, two arms, two legs. */
constexpr int NumHitboxes = 7;
using FBodyFrame = std::array<FHitCapsule, NumHitboxes>;
/** Hitboxes from place, facing and height, for servers that do not animate skeletons. Centre is the middle of the character's capsule. */
inline FBodyFrame BodyFrame(const FVec3& C, double YawDeg, double HalfHeight, bool bLying = false)
{
	const double A = YawDeg * 0.017453292519943295, S = std::sin(A), K = std::cos(A), H = 2 * HalfHeight;
	const auto P = [&](double Fwd, double Side, double Up01) { if (bLying) { const double X = (Up01 - .5) * H; return FVec3{C.X + K * X - S * Side, C.Y + S * X + K * Side, C.Z - HalfHeight + 25 + Fwd}; } return FVec3{C.X + K * Fwd - S * Side, C.Y + S * Fwd + K * Side, C.Z - HalfHeight + Up01 * H}; };
	return {{{P(4, 0, .92), P(4, 0, .925), 13, EHitZone::Head}, {P(0, -6, .70), P(0, 6, .70), 19, EHitZone::Body}, {P(0, -5, .52), P(0, 5, .52), 17, EHitZone::Body},
		{P(4, -27, .76), P(16, -25, .55), 7, EHitZone::Limb}, {P(4, 27, .76), P(16, 25, .55), 7, EHitZone::Limb}, {P(0, -10, .46), P(0, -12, .04), 9, EHitZone::Limb}, {P(0, 10, .46), P(0, 12, .04), 9, EHitZone::Limb}}};
}
/** Distance along the shot to a capsule, or -1. Marches to the surface, exact to a millimetre. */
inline double RayCapsule(const FVec3& O, const FVec3& D, double Max, const FHitCapsule& C)
{
	const FVec3 AB = C.B - C.A; const double LL = Dot(AB, AB); double T = 0;
	for (int i = 0; i < 64; ++i) { const FVec3 P = O + D * T; const double K = LL > 1e-9 ? std::clamp(Dot(P - C.A, AB) / LL, 0.0, 1.0) : 0; const double Gap = Length(P - C.A - AB * K) - C.R; if (Gap < 0.1) return T; T += Gap; if (T > Max) return -1; }
	return -1;
}
struct FBodyHit { double Distance = -1; EHitZone Zone = EHitZone::Body; };
/** Nearest zone. A head within 12 cm behind an arm or the neck still counts as a head. */
inline FBodyHit HitBody(const FBodyFrame& F, const FVec3& O, const FVec3& D, double Max)
{
	FBodyHit H; double Head = -1;
	for (const FHitCapsule& C : F) { const double T = RayCapsule(O, D, Max, C); if (T < 0) continue; if (C.Zone == EHitZone::Head) Head = T; if (H.Distance < 0 || T < H.Distance) H = {T, C.Zone}; }
	if (Head >= 0 && Head < H.Distance + 12) H.Zone = EHitZone::Head;
	return H;
}
/** One second of bodies at 30 Hz. */
class FBodyHistory
{
public:
	static constexpr std::size_t Cap = 32;
	void Add(double T, const FBodyFrame& F) { if (Count && T <= At(Count - 1).T) return; Buf[(Head + Count) % Cap] = {T, F}; if (Count < Cap) ++Count; else Head = (Head + 1) % Cap; }
	bool Sample(double T, FBodyFrame& Out) const
	{
		if (!Count) return false;
		if (T <= At(0).T) { Out = At(0).F; return true; }
		for (std::size_t i = 1; i < Count; ++i)
		{
			const S &A = At(i - 1), &B = At(i); if (T > B.T) continue;
			const double K = (T - A.T) / (B.T - A.T); Out = B.F;
			if (Length(B.F[1].A - A.F[1].A) > 500) return true;   // teleported: do not draw a body in between
			for (int b = 0; b < NumHitboxes; ++b) { Out[b].A = A.F[b].A + (B.F[b].A - A.F[b].A) * K; Out[b].B = A.F[b].B + (B.F[b].B - A.F[b].B) * K; }
			return true;
		}
		Out = At(Count - 1).F; return true;
	}
	double LastTime() const { return Count ? At(Count - 1).T : -1e9; }
private:
	struct S { double T = 0; FBodyFrame F{}; };
	const S& At(std::size_t i) const { return Buf[(Head + i) % Cap]; }
	std::array<S, Cap> Buf{}; std::size_t Head = 0, Count = 0;
};

// ---- Which moment did the shooter see?
enum class EShotTime : uint8_t { Good, Adjusted, Rejected };
/**
 * ClientTime: the client's copy of the server clock. It runs behind by the trip to the client, so it already contains RTT/2.
 * Interp: how much later other players are drawn. A stamp that does not fit the measured round trip is replaced by the expected one;
 * stamps from the future, or more than 250 ms older than the connection explains, refuse the shot.
 */
inline EShotTime ViewTime(double Now, double ClientTime, double Rtt, double Interp, double& Out, double MaxRewind = 0.2)
{
	if (!std::isfinite(ClientTime)) return EShotTime::Rejected;
	Rtt = std::clamp(std::isfinite(Rtt) ? Rtt : 0.0, 0.0, 1.0);
	const double Age = Now - ClientTime; if (Age < -0.05 || Age > 0.25 + Rtt) return EShotTime::Rejected;
	const bool bFits = std::fabs(Age - Rtt) <= 0.08;
	Out = std::clamp((bFits ? ClientTime : Now - Rtt) - Interp, Now - MaxRewind, Now);
	return bFits ? EShotTime::Good : EShotTime::Adjusted;
}
/** Counts things honest clients almost never do. For review, never for automatic bans. */
struct FSuspicion { int32_t Origin = 0, Time = 0, Rate = 0, Shots = 0, Heads = 0, Hits = 0; bool IsOdd() const { return Origin + Time > 20 || Rate > 60 || (Hits > 60 && Heads * 10 > Hits * 8); } };
}
