// UNIQUE COMBAT - Phases 13, 17, 18. Engine-free match, storm, team and progression rules.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <map>
#include <set>
#include <vector>
namespace UCRules {
enum class EMatchState : uint8_t { WaitingForPlayers, Warmup, Airship, Playing, Ended };
struct FStormPhase { float WaitSec, ShrinkSec, EndRadius, DamagePerSec; }; // radius in metres
inline const std::vector<FStormPhase>& DefaultStorm()
{
	static const std::vector<FStormPhase> P = {{120,120,950,1},{90,90,600,1},{75,75,350,2},{60,60,180,5},{45,45,80,8},{30,40,25,10},{20,40,0,10}};
	return P;
}
struct FCircle { double X = 0, Y = 0, R = 0; };
/** Next circle always fits inside the current one. Angle01/Dist01 are server random numbers in [0,1). */
inline FCircle NextCircle(const FCircle& C, double NextR, double Angle01, double Dist01)
{
	NextR = std::clamp(NextR, 0.0, C.R);
	const double D = (C.R - NextR) * std::sqrt(std::clamp(Dist01, 0.0, 1.0)), A = Angle01 * 6.283185307179586;
	return {C.X + std::cos(A) * D, C.Y + std::sin(A) * D, NextR};
}
inline FCircle LerpCircle(const FCircle& A, const FCircle& B, double T) { T = std::clamp(T, 0.0, 1.0); return {A.X + (B.X - A.X) * T, A.Y + (B.Y - A.Y) * T, A.R + (B.R - A.R) * T}; }
inline bool InStorm(const FCircle& Safe, double X, double Y) { return std::hypot(X - Safe.X, Y - Safe.Y) > Safe.R; }

/** Tracks living players by team. Placement = number of teams still alive when a team is wiped out, plus one. */
class FPlacementTracker
{
public:
	void AddPlayer(int32_t Player, int32_t Team) { TeamOf[Player] = Team; Alive[Team].insert(Player); }
	/** Returns the team's placement if this wiped it out, otherwise 0. Repeats and unknown players are ignored. */
	int32_t Eliminate(int32_t Player)
	{
		const auto It = TeamOf.find(Player); if (It == TeamOf.end()) return 0;
		auto T = Alive.find(It->second); if (T == Alive.end() || !T->second.erase(Player)) return 0;
		if (!T->second.empty()) return 0;
		Alive.erase(T); return (int32_t)Alive.size() + 1;
	}
	int32_t TeamsAlive() const { return (int32_t)Alive.size(); }
	int32_t PlayersAlive() const { int32_t N = 0; for (const auto& T : Alive) N += (int32_t)T.second.size(); return N; }
	bool IsOver() const { return Alive.size() <= 1; }
	int32_t Winner() const { return Alive.size() == 1 ? Alive.begin()->first : -1; }
private:
	std::map<int32_t, int32_t> TeamOf; std::map<int32_t, std::set<int32_t>> Alive;
};
/** Fills teams without splitting parties (largest first). Parties over TeamSize are rejected with an empty result. */
inline std::vector<std::vector<int32_t>> AssignTeams(std::vector<std::vector<int32_t>> Parties, int32_t TeamSize)
{
	std::vector<std::vector<int32_t>> Teams;
	for (const auto& P : Parties) if (P.empty() || (int32_t)P.size() > TeamSize) return {};
	std::stable_sort(Parties.begin(), Parties.end(), [](const auto& A, const auto& B) { return A.size() > B.size(); });
	for (const auto& P : Parties)
	{
		auto T = std::find_if(Teams.begin(), Teams.end(), [&](const auto& X) { return (int32_t)(X.size() + P.size()) <= TeamSize; });
		if (T == Teams.end()) Teams.push_back(P); else T->insert(T->end(), P.begin(), P.end());
	}
	return Teams;
}
inline int32_t XpForMatch(int32_t Placement, int32_t Eliminations, float MinutesAlive)
{
	const int32_t Place = Placement == 1 ? 300 : Placement <= 5 && Placement > 0 ? 150 : Placement <= 20 && Placement > 0 ? 75 : 0;
	return Place + std::clamp(Eliminations, 0, 99) * 50 + (int32_t)(std::clamp(MinutesAlive, 0.f, 40.f) * 10.f);
}
}
