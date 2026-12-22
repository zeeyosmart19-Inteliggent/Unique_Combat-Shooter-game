// UNIQUE COMBAT - Phase 08. Engine-free close combat: combos, charge, reach and what the server accepts.
#pragma once
#include "Rules/LagComp.h"
#include "Rules/VecMath.h"
#include <cstdint>
#include <vector>
namespace UCRules {
struct FMelee
{
	int32_t Id; const char* Name; float Damage, Head, Reach, ArcDeg, Windup, Active, Recover; int32_t Combo; float ComboBonus, ChargeSeconds, ChargeBonus, StunSeconds, Push, Structure; float LootWeight; uint8_t MinRarity;
};
inline const std::vector<FMelee>& MeleeWeapons()
{
	static const std::vector<FMelee> M = {
		{1, "Splitter", 20, 1.0f, 220, 50, .18f, .12f, .36f, 1, 0, 0, 0, 0, 0, 1, 0, 0},                          // harvest tool: same swing, its own damage type
		{80, "Ribbon Blade", 32, 1.15f, 210, 85, .10f, .12f, .20f, 3, .35f, 0, 0, 0, 100, .5f, 4, 1},              // third hit is the strong one
		{81, "Anvil Hammer", 45, 1.0f, 240, 70, .34f, .16f, .50f, 1, 0, .9f, 1.0f, 0, 600, 4, 3, 2},
		{82, "Shock Baton", 26, 1.0f, 200, 60, .16f, .12f, .32f, 2, .1f, 0, 0, .7f, 60, .5f, 3, 1}};
	return M;
}
inline const FMelee* FindMelee(int32_t Id) { for (const FMelee& M : MeleeWeapons()) if (M.Id == Id) return &M; return nullptr; }
inline float SwingSeconds(const FMelee& M) { return M.Windup + M.Active + M.Recover; }
/** SERVER. One swing at a time, in order; a combo goes on when the next swing follows within 0.6 s. */
struct FMeleeState
{
	double Start = -1, Ready = 0; int32_t Step = 0; float Charge = 0; bool bStruck = true; int32_t Hits[4] = {}, NumHits = 0;
	bool Begin(const FMelee& M, double Now, float ChargeHeld, double Tolerance = 0.05)
	{
		if (!std::isfinite(ChargeHeld) || Now + Tolerance < Ready) return false;
		// A charge is time the server saw pass since the last swing, whatever the client says.
		Charge = M.ChargeSeconds > 0 ? std::clamp(static_cast<float>(std::min<double>(ChargeHeld, Now - Ready)) / M.ChargeSeconds, 0.f, 1.f) : 0.f;
		Step = Start > 0 && Now - Ready < 0.6 ? (Step + 1) % M.Combo : 0; Start = std::max(Now, Ready); Ready = Start + SwingSeconds(M); bStruck = false; NumHits = 0; return true;
	}
	bool InWindow(const FMelee& M, double Now) const { return Now >= Start + M.Windup && Now <= Start + M.Windup + M.Active + 0.05; }
	/** Each body once per swing, four at most. */
	bool Mark(int32_t Body) { for (int i = 0; i < NumHits; ++i) if (Hits[i] == Body) return false; if (NumHits >= 4) return false; Hits[NumHits++] = Body; return true; }
};
/** Where the edge points during the swing, -1 to 1 across the arc. */
inline double SwingAngle(const FMelee& M, double T01, int32_t Step) { const double A = (std::clamp(T01, 0.0, 1.0) - .5) * M.ArcDeg; return Step % 2 ? -A : A; }
/** Is the closest point of a body inside the reach and the arc? Eye and look are the server's. Returns distance or -1. */
inline double InReach(const FMelee& M, const FVec3& Eye, const FVec3& Look, const FVec3& Body, double BodyRadius)
{
	FVec3 D = Body - Eye; const double L = Length(D); if (L - BodyRadius > M.Reach) return -1; if (L < BodyRadius + 20) return 0;
	const double Edge = std::asin(std::min(1.0, BodyRadius / L)) * 57.29578, A = std::acos(std::clamp(Dot(D * (1 / L), Look), -1.0, 1.0)) * 57.29578;
	return A - Edge <= M.ArcDeg / 2 ? L - BodyRadius : -1;
}
/** Backstab is worth 30 percent, no more: surprise helps, it does not decide. */
inline float MeleeDamage(const FMelee& M, int32_t Step, float Charge, bool bHead, bool bBehind, int Rarity)
{
	return M.Damage * (Step == M.Combo - 1 && M.Combo > 1 ? 1 + M.ComboBonus : 1.f) * (1 + M.ChargeBonus * Charge) * (bHead ? M.Head : bBehind ? 1.3f : 1.f) * (1 + 0.05f * Rarity);
}
}
