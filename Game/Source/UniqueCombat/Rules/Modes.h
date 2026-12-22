// UNIQUE COMBAT - Phase 17. Game modes as data: validated configs, team wipe and placement, filling teams with real players only, Team Battle tickets and capture points, autobalance.
// AUTHORITY ROLE: SERVER only. A mode is a row of data plus these rules; no mode has its own copy of match code.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <map>
#include <set>
#include <string>
#include <vector>
namespace UCRules {
enum class EWinType : uint8_t { LastTeamStanding, Tickets, Score };
struct FModeConfig
{
	std::string Id; int Version = 1; bool bEnabled = true; int PlayerCap = 100, TeamSize = 1; std::string ZoneTable = "br8"; double LootMultiplier = 1; bool bBuilding = true;
	double RespawnSeconds = 0; double TimeLimit = 0; EWinType Win = EWinType::LastTeamStanding; int VictoryScore = 0; bool bFriendlyFire = false; std::string Pool = "public"; bool bRewards = true; bool bOffline = false;
};
/** Problems with a config; empty means it can load. Invalid configs are rejected at load time, never at match start. */
inline std::vector<std::string> ValidateMode(const FModeConfig& M)
{
	std::vector<std::string> E;
	if (M.Id.empty()) E.push_back("id empty"); if (M.Version < 1) E.push_back("version"); if (M.PlayerCap < 1 || M.PlayerCap > 100) E.push_back("player cap"); if (M.TeamSize < 1 || M.TeamSize > M.PlayerCap) E.push_back("team size");
	else if (M.PlayerCap % M.TeamSize != 0) E.push_back("cap not a multiple of team size"); if (M.LootMultiplier < 0.25 || M.LootMultiplier > 4) E.push_back("loot multiplier"); if (M.RespawnSeconds < 0 || M.RespawnSeconds > 60) E.push_back("respawn seconds");
	if (M.Win == EWinType::LastTeamStanding && M.VictoryScore != 0) E.push_back("last team standing has no score"); if (M.Win != EWinType::LastTeamStanding && (M.VictoryScore <= 0 || M.TimeLimit <= 0)) E.push_back("score modes need a score and a time limit");
	if (M.Win == EWinType::LastTeamStanding && M.RespawnSeconds > 0) E.push_back("respawn in a last-team-standing mode"); if (M.Pool != "public" && M.bRewards) E.push_back("rewards outside the public pool"); if (M.bOffline && M.bRewards) E.push_back("rewards offline");
	if (M.Pool != "public" && M.Pool != "custom" && M.Pool != "offline") E.push_back("pool"); return E;
}
inline std::vector<FModeConfig> LaunchModes()
{
	FModeConfig Solo; Solo.Id = "solo";
	FModeConfig Duo = Solo; Duo.Id = "duo"; Duo.PlayerCap = 100; Duo.TeamSize = 2;   // 50 teams of 2
	FModeConfig Squad = Solo; Squad.Id = "squad"; Squad.TeamSize = 4;                // 25 teams of 4
	FModeConfig TB; TB.Id = "teambattle"; TB.PlayerCap = 32; TB.TeamSize = 16; TB.ZoneTable = "none"; TB.RespawnSeconds = 6; TB.TimeLimit = 900; TB.Win = EWinType::Tickets; TB.VictoryScore = 150;
	FModeConfig Pr; Pr.Id = "practice"; Pr.PlayerCap = 1; Pr.Pool = "offline"; Pr.bOffline = true; Pr.bRewards = false; Pr.ZoneTable = "none";
	FModeConfig Cu; Cu.Id = "custom"; Cu.Pool = "custom"; Cu.bRewards = false;
	return {Solo, Duo, Squad, TB, Pr, Cu};
}
class FModeRegistry
{
public:
	/** Loads every valid config; returns the ids that were rejected. */
	std::vector<std::string> Load(const std::vector<FModeConfig>& In) { std::vector<std::string> Bad; for (const FModeConfig& M : In) { if (ValidateMode(M).empty() && !ById.count(M.Id)) ById[M.Id] = M; else Bad.push_back(M.Id); } return Bad; }
	/** Remote switch (feature flag): a disabled mode cannot be queued. Unknown ids are ignored. */
	void SetEnabled(const std::string& Id, bool b) { auto I = ById.find(Id); if (I != ById.end()) I->second.bEnabled = b; }
	const FModeConfig* Get(const std::string& Id) const { auto I = ById.find(Id); return I == ById.end() ? nullptr : &I->second; }
	bool CanQueue(const std::string& Id) const { const FModeConfig* M = Get(Id); return M && M->bEnabled && !M->bOffline && M->Pool == "public"; }
	size_t Count() const { return ById.size(); }
private:
	std::map<std::string, FModeConfig> ById;
};
// ----- last team standing
class FTeamBoard
{
public:
	/** One entry per team: its player ids. */
	void Setup(const std::vector<std::vector<int>>& Teams) { Members = Teams; Alive.clear(); Placement.assign(Teams.size(), 0); for (size_t T = 0; T < Teams.size(); ++T) for (int P : Teams[T]) { Alive.insert(P); TeamOf[P] = (int)T; } }
	int AliveTeams() const { int N = 0; for (size_t T = 0; T < Members.size(); ++T) N += TeamAlive((int)T) ? 1 : 0; return N; }
	bool TeamAlive(int T) const { for (int P : Members[T]) if (Alive.count(P)) return true; return false; }
	/** Returns the team index if this elimination wiped it. The wiped team's placement is the number of teams alive just before: last out = 1st. */
	int Eliminate(int Player)
	{
		if (!Alive.count(Player)) return -1; const int T = TeamOf[Player]; const int Before = AliveTeams(); Alive.erase(Player); if (TeamAlive(T)) return -1; Placement[T] = Before; return T;
	}
	int Winner() const { if (AliveTeams() != 1) return -1; for (size_t T = 0; T < Members.size(); ++T) if (TeamAlive((int)T)) return (int)T; return -1; }
	int PlacementOf(int Team) const { return Placement[Team] ? Placement[Team] : (Winner() == Team ? 1 : 0); }
	std::set<int> Alive; std::vector<std::vector<int>> Members; std::vector<int> Placement; std::map<int, int> TeamOf;
};
/** Fills teams from queued parties without splitting a party and without bots. Parties are packed largest first. Returns teams as lists of party sizes. */
inline std::vector<std::vector<int>> FillTeams(std::vector<int> PartySizes, int TeamSize)
{
	std::sort(PartySizes.begin(), PartySizes.end(), std::greater<int>()); std::vector<std::vector<int>> Teams; std::vector<int> Room;
	for (int P : PartySizes) { if (P > TeamSize) continue; bool Placed = false; for (size_t T = 0; T < Teams.size() && !Placed; ++T) if (Room[T] >= P) { Teams[T].push_back(P); Room[T] -= P; Placed = true; } if (!Placed) { Teams.push_back({P}); Room.push_back(TeamSize - P); } }
	return Teams;
}
// ----- Team Battle
struct FCapturePoint
{
	double Control = 0;   // -100 = team 0 owns, +100 = team 1 owns
	int Owner = -1;
	/** Players of each team inside the circle. Contested (both) = frozen. One team = moves toward its side at 10 per second for the first player, +25% for each extra player up to 3. Empty = neutral progress fades. */
	void Tick(double Dt, int In0, int In1)
	{
		if (In0 > 0 && In1 > 0) return;
		if (In0 > 0 || In1 > 0) { const int N = std::min(3, std::max(In0, In1)); const double Rate = 10.0 * (1 + 0.25 * (N - 1)) * Dt; Control += (In1 > 0 ? Rate : -Rate); Control = std::min(100.0, std::max(-100.0, Control)); }
		else if (Owner < 0) { const double Fade = 2.0 * Dt; Control = Control > 0 ? std::max(0.0, Control - Fade) : std::min(0.0, Control + Fade); }
		if (Control <= -100) Owner = 0; else if (Control >= 100) Owner = 1; else if (Owner == 0 && Control > -50) Owner = -1; else if (Owner == 1 && Control < 50) Owner = -1;   // an owner keeps the point until the other side has pushed it halfway
	}
};
struct FTeamBattle
{
	int Tickets[2] = {150, 150}; FCapturePoint Points[3]; double Elapsed = 0, DrainClock = 0, TimeLimit = 900; bool bOver = false; int WinnerTeam = -1;   // -1 on a draw
	int DeathLoss[2] = {0, 0}, DrainLoss[2] = {0, 0};
	void Death(int Team) { if (bOver) return; const int Before = Tickets[Team]; Tickets[Team] = std::max(0, Tickets[Team] - 1); DeathLoss[Team] += Before - Tickets[Team]; Check(); }
	/** Every 10 seconds each point owned by a team costs the other team one ticket. */
	void Tick(double Dt, const int In[3][2])
	{
		if (bOver) return; Elapsed += Dt; for (int P = 0; P < 3; ++P) Points[P].Tick(Dt, In[P][0], In[P][1]);
		DrainClock += Dt; while (DrainClock >= 10) { DrainClock -= 10; for (int P = 0; P < 3; ++P) if (Points[P].Owner >= 0) { const int Loser = 1 - Points[P].Owner; if (Tickets[Loser] > 0) { --Tickets[Loser]; ++DrainLoss[Loser]; } } }
		Check();
	}
	int Owned(int Team) const { int N = 0; for (const FCapturePoint& P : Points) N += P.Owner == Team; return N; }
	void Check()
	{
		if (bOver) return; if (Tickets[0] == 0 || Tickets[1] == 0) { bOver = true; WinnerTeam = Tickets[0] == 0 && Tickets[1] == 0 ? -1 : Tickets[0] == 0 ? 1 : 0; return; }
		if (Elapsed >= TimeLimit) { bOver = true; WinnerTeam = Tickets[0] != Tickets[1] ? (Tickets[0] > Tickets[1] ? 0 : 1) : Owned(0) != Owned(1) ? (Owned(0) > Owned(1) ? 0 : 1) : -1; }
	}
};
/** Respawn: 6 seconds waiting, then 3 seconds of protection that ends early when the player fires. */
struct FRespawn { double DiedAt = 0, Wait = 6, Protect = 3; bool CanSpawn(double Now) const { return Now - DiedAt >= Wait; } bool Protected(double Now, bool bFired) const { return !bFired && Now - DiedAt >= Wait && Now - DiedAt < Wait + Protect; } };
/** Snake draft by MMR: strongest to team 0, next two to team 1, and so on. The team totals differ by at most one player's MMR gap. */
inline void Autobalance(std::vector<int> Mmr, std::vector<int>& Team0, std::vector<int>& Team1)
{
	std::vector<int> Idx(Mmr.size()); for (size_t I = 0; I < Idx.size(); ++I) Idx[I] = (int)I; std::sort(Idx.begin(), Idx.end(), [&](int A, int B) { return Mmr[A] > Mmr[B] || (Mmr[A] == Mmr[B] && A < B); });
	Team0.clear(); Team1.clear(); for (size_t I = 0; I < Idx.size(); ++I) { const size_t Round = I / 2; const bool First = (I % 2 == 0); ((Round % 2 == 0) == First ? Team0 : Team1).push_back(Idx[I]); }
}
/** Late join goes to the team with fewer players; with equal sizes, to the one with the lower total MMR. */
inline int LateJoinTeam(int Size0, int Size1, long Mmr0, long Mmr1) { return Size0 != Size1 ? (Size0 < Size1 ? 0 : 1) : (Mmr0 <= Mmr1 ? 0 : 1); }
inline int MvpScore(int Kills, int Assists, int Captures, int Revives) { return Kills * 100 + Assists * 50 + Captures * 150 + Revives * 75; }
}
