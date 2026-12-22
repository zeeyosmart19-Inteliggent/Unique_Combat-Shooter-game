// UNIQUE COMBAT - Phase 07. Doors, lifts, hold-to-use, the dial puzzle. Engine-free.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
namespace UCRules {
/** Hold prompts. The server starts its own clock and accepts the end only when enough time passed on it. */
struct FHoldCheck { uint32_t Target = 0; double Since = -1; void Begin(uint32_t T, double Now) { Target = T; Since = Now; } void Cancel() { Since = -1; } bool End(uint32_t T, double Now, double Need, double Slack = .15) { const bool bOk = Since >= 0 && T == Target && Now - Since >= Need - Slack; Since = -1; return bOk; } };

/** Lift. Calls are bits, so any number of players pressing buttons costs nothing and nothing is forgotten. */
struct FLift
{
	int Stops = 2, At = 0, To = 0, Way = 1; uint32_t Calls = 0; double Start = 0, Free = 0; double Storey = 300, Speed = 400, DoorSeconds = 2.5;
	bool Call(int Stop) { if (Stop < 0 || Stop >= Stops) return false; Calls |= 1u << Stop; return true; }
	double Arrive() const { return Start + std::abs(To - At) * Storey / Speed; }
	bool IsMoving(double Now) const { return To != At && Now < Arrive(); }
	double Height(double Now) const { const double T = To == At ? 1 : std::clamp((Now - Start) / std::max(.01, Arrive() - Start), 0., 1.), S = T * T * (3 - 2 * T); return (At + (To - At) * S) * Storey; }
	/** SERVER, a few times a second. True when a new trip begins. */
	bool Step(double Now)
	{
		if (To != At) { if (Now < Arrive()) return false; At = To; Calls &= ~(1u << At); Free = Now + DoorSeconds; return false; }
		Calls &= ~(1u << At); if (!Calls || Now < Free) return false;
		for (int Turn = 0; Turn < 2; ++Turn) { for (int s = At + Way; s >= 0 && s < Stops; s += Way) if (Calls >> s & 1) { To = s; Start = Now; return true; } Way = -Way; }
		return false;
	}
};

/** Three dials with eight symbols. The answer comes from the match seed, and clues in the world show it. */
struct FDials
{
	std::array<uint8_t, 3> Answer{}, Now{}; bool bSolved = false;
	void Reset(uint32_t Seed) { for (int i = 0; i < 3; ++i) { Seed ^= Seed << 13; Seed ^= Seed >> 17; Seed ^= Seed << 5; Answer[static_cast<size_t>(i)] = static_cast<uint8_t>(1 + (Seed >> 8) % 7); } Now = {}; bSolved = false; }   // never 0, so it is not open at the start
	bool Turn(int Dial) { if (bSolved || Dial < 0 || Dial > 2) return false; uint8_t& D = Now[static_cast<size_t>(Dial)]; D = (D + 1) % 8; bSolved = Now == Answer; return true; }
};

/** Doors. */
enum class EDoor : uint8_t { Closed, Front, Back, Gone };
struct FDoorRules
{
	float Hp = 150; EDoor State = EDoor::Closed; bool bLocked = false; double OpenedAt = 0;
	/** bUserInFront: the user stands on the +X side. The leaf swings away from them. */
	bool Use(bool bUserInFront, bool bHasKey, double Now) { if (State == EDoor::Gone) return false; if (bLocked) { if (!bHasKey) return false; bLocked = false; } if (State == EDoor::Closed) { State = bUserInFront ? EDoor::Back : EDoor::Front; OpenedAt = Now; } else State = EDoor::Closed; return true; }
	/** bBlocked: somebody stands in the way. */
	bool AutoClose(double Now, double After, bool bBlocked) { if (After <= 0 || (State != EDoor::Front && State != EDoor::Back) || Now - OpenedAt < After || bBlocked) return false; State = EDoor::Closed; return true; }
	bool Damage(float D) { if (State == EDoor::Gone || !(D > 0)) return false; Hp -= D; if (Hp > 0) return false; State = EDoor::Gone; return true; }
};
}
