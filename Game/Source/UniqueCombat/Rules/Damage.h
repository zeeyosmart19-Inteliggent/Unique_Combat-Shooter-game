// UNIQUE COMBAT - Phase 10. Engine-free rules (plain C++17): compiled by Unreal AND by Tools/rules_tests.
#pragma once
#include <algorithm>
#include <cmath>
namespace UCRules {
struct FVitals { float Health = 100.f; float Shield = 0.f; float MaxHealth = 100.f; float MaxShield = 100.f; };
struct FDamageOutcome { float ToShield = 0.f; float ToHealth = 0.f; bool bEliminated = false; bool bShieldBroke = false; };

/** Shield absorbs first unless bypassed (storm and fall damage bypass it). Invalid amounts are ignored. */
inline FDamageOutcome ApplyDamage(FVitals& V, float Amount, bool bBypassShield)
{
	FDamageOutcome O;
	if (!std::isfinite(Amount) || Amount <= 0.f || V.Health <= 0.f) return O;
	if (!bBypassShield && V.Shield > 0.f)
	{
		O.ToShield = std::min(V.Shield, Amount);
		V.Shield -= O.ToShield;
		O.bShieldBroke = V.Shield <= 0.f;
	}
	O.ToHealth = std::min(V.Health, Amount - O.ToShield);
	V.Health -= O.ToHealth;
	O.bEliminated = V.Health <= 0.f;
	return O;
}
/** Heals up to Cap (small heals stop below full). Returns the amount restored; the dead cannot be healed. */
inline float HealHealth(FVitals& V, float Amount, float Cap)
{
	if (!std::isfinite(Amount) || Amount <= 0.f || V.Health <= 0.f) return 0.f;
	const float Before = V.Health;
	V.Health = std::max(Before, std::min(Before + Amount, std::min(Cap, V.MaxHealth)));
	return V.Health - Before;
}
inline float AddShield(FVitals& V, float Amount, float Cap)
{
	if (!std::isfinite(Amount) || Amount <= 0.f || V.Health <= 0.f) return 0.f;
	const float Before = V.Shield;
	V.Shield = std::max(Before, std::min(Before + Amount, std::min(Cap, V.MaxShield)));
	return V.Shield - Before;
}
}
