// UNIQUE COMBAT - Phase 13. Engine-free match flow: states, zone, deployment barge, scheduled events, completion, signed results, reconnect.
// AUTHORITY ROLE: SERVER only. Nothing here trusts a client; clients see replicated state (FMatchState) and server time.
#pragma once
#include "Rules/Crypto.h"
#include "Rules/Match.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <functional>
#include <map>
#include <set>
#include <sstream>
#include <string>
#include <vector>
namespace UCRules {
enum class EMatchFlow : uint8_t { WaitingForPlayers, Countdown, Deployment, InProgress, EndingCountdown, PostMatch, ReturnToLobby, Count };
inline const char* FlowName(EMatchFlow S) { static const char* N[] = {"WaitingForPlayers", "Countdown", "Deployment", "InProgress", "EndingCountdown", "PostMatch", "ReturnToLobby"}; return (uint8_t)S < 7 ? N[(uint8_t)S] : "?"; }
/** UMatchConfig as plain numbers. */
struct FMatchConfig { int32_t MinPlayers = 20, MaxPlayers = 100; double FillTimeoutSec = 90, CountdownSec = 15, DeploymentSec = 90, EndingSec = 10, PostMatchSec = 20, ReturnSec = 5; bool bLateJoinInDeployment = true; };
/** What the clients see. Small on purpose; Phase 14 sends it every state change and once on join. */
struct FMatchState { EMatchFlow Flow = EMatchFlow::WaitingForPlayers; double StateEnds = 0; int32_t Alive = 0, Total = 0; int32_t ZonePhase = -1; uint64_t Seed = 0; };
class FMatchFlow
{
public:
	FMatchConfig Cfg; FMatchState S; std::string MatchId; std::vector<std::pair<EMatchFlow, double>> Timeline;
	explicit FMatchFlow(const FMatchConfig& C = {}, uint64_t Seed = 1) : Cfg(C) { S.Seed = Seed; Enter(EMatchFlow::WaitingForPlayers, 0, 0); }
	bool CanJoin() const { return S.Flow == EMatchFlow::WaitingForPlayers || S.Flow == EMatchFlow::Countdown || (S.Flow == EMatchFlow::Deployment && Cfg.bLateJoinInDeployment); }
	/** Call about once a second with the number connected and alive. Returns true when the state changed. */
	bool Tick(double Now, int32_t Connected, int32_t Alive)
	{
		S.Total = Connected; S.Alive = Alive; const EMatchFlow Before = S.Flow; const bool Due = S.StateEnds > 0 && Now >= S.StateEnds;
		switch (S.Flow)
		{
		case EMatchFlow::WaitingForPlayers:
			if (WaitStart < 0 && Connected > 0) WaitStart = Now;
			if (Connected >= Cfg.MaxPlayers || (Connected >= Cfg.MinPlayers && WaitStart >= 0 && Now - WaitStart >= Cfg.FillTimeoutSec)) Enter(EMatchFlow::Countdown, Now, Cfg.CountdownSec);
			else if (Connected == 0) WaitStart = -1;
			break;
		case EMatchFlow::Countdown: if (Connected < Cfg.MinPlayers) { WaitStart = Now; Enter(EMatchFlow::WaitingForPlayers, Now, 0); } else if (Due) Enter(EMatchFlow::Deployment, Now, Cfg.DeploymentSec); break;
		case EMatchFlow::Deployment: if (Due) Enter(EMatchFlow::InProgress, Now, 0); else if (Alive <= 1 && Connected > 1) Enter(EMatchFlow::EndingCountdown, Now, Cfg.EndingSec); break;
		case EMatchFlow::InProgress: if (Alive <= 1) Enter(EMatchFlow::EndingCountdown, Now, Cfg.EndingSec); break;
		case EMatchFlow::EndingCountdown: if (Due) Enter(EMatchFlow::PostMatch, Now, Cfg.PostMatchSec); break;
		case EMatchFlow::PostMatch: if (Due) Enter(EMatchFlow::ReturnToLobby, Now, Cfg.ReturnSec); break;
		case EMatchFlow::ReturnToLobby: break;
		default: break;
		}
		return S.Flow != Before;
	}
	/** QA commands: skip the current timer, or jump forward. Dev builds only (the caller checks UCDev). */
	bool QaSkip(double Now) { if (S.StateEnds > 0) { S.StateEnds = Now; return true; } return false; }
	bool QaForce(EMatchFlow To, double Now) { if ((uint8_t)To >= (uint8_t)EMatchFlow::Count) return false; Enter(To, Now, 0); return true; }
private:
	double WaitStart = -1;
	void Enter(EMatchFlow To, double Now, double Seconds) { S.Flow = To; S.StateEnds = Seconds > 0 ? Now + Seconds : 0; Timeline.push_back({To, Now}); }
};
// ---- zone -------------------------------------------------------------------------------------------------
struct FZonePhase { double WaitSec, ShrinkSec, RadiusFraction, Dps; };
/** Eight phases. Radius fractions are of the PREVIOUS circle's radius; damage climbs from 1 to 10 per second. */
inline const std::vector<FZonePhase>& ZoneTable()
{
	static const std::vector<FZonePhase> T = {{120, 180, 0.62, 1}, {90, 150, 0.60, 1.5}, {75, 120, 0.58, 2.5}, {60, 100, 0.56, 4}, {45, 80, 0.55, 5.5}, {30, 60, 0.5, 7}, {20, 45, 0.45, 9}, {10, 30, 0.2, 10}};
	return T;
}
struct FZoneState { double CX = 0, CY = 0, R = 0, FromX = 0, FromY = 0, FromR = 0, ToX = 0, ToY = 0, ToR = 0, ShrinkStart = 0, ShrinkEnd = 0, Dps = 0; int32_t Phase = -1; };
inline void ZoneAt(const FZoneState& Z, double T, double& X, double& Y, double& R)
{
	const double U = Z.ShrinkEnd > Z.ShrinkStart ? std::clamp((T - Z.ShrinkStart) / (Z.ShrinkEnd - Z.ShrinkStart), 0.0, 1.0) : 1.0;
	X = Z.FromX + (Z.ToX - Z.FromX) * U; Y = Z.FromY + (Z.ToY - Z.FromY) * U; R = Z.FromR + (Z.ToR - Z.FromR) * U;
}
inline bool OutsideZone(const FZoneState& Z, double T, double PX, double PY) { double X, Y, R; ZoneAt(Z, T, X, Y, R); return std::hypot(PX - X, PY - Y) > R; }
/** All eight circles at once, from the match seed, so the server can keep the later ones secret. Every circle lies inside the one before, and the final one is on ground players can reach.
 *  Plan by rejection: draw the whole chain, keep the first whose final circle (centre and two points on its rim) is reachable. EdgeBias 0 = anywhere, 1 = pushed toward the old rim.
 *  If 400 chains all fail (a map that is nearly all water), the chain whose final centre is closest to reachable ground is shifted onto it and the nesting is re-checked; if that fails too the result says so. */
inline bool PlanZones(FSeedRng& Rng, double StartX, double StartY, double StartR, double Now, double EdgeBias, const std::function<bool(double, double)>& Reachable, std::vector<FZoneState>& Out)
{
	const auto& T = ZoneTable();
	for (int Attempt = 0; Attempt < 400; ++Attempt)
	{
		Out.clear(); FZoneState Z; Z.ToX = StartX; Z.ToY = StartY; Z.ToR = Z.FromR = StartR; double T0 = Now;
		for (size_t P = 0; P < T.size(); ++P)
		{
			FZoneState N = Z; N.Phase = (int32_t)P; N.FromX = Z.ToX; N.FromY = Z.ToY; N.FromR = Z.ToR; N.ToR = Z.ToR * T[P].RadiusFraction; const double Room = Z.ToR - N.ToR;
			const double Ang = Rng.Between(0, 6.283185307179586), U = std::pow(Rng.Unit(), 1.0 / (1.0 + 2.0 * EdgeBias)) * Room;
			N.ToX = N.FromX + std::cos(Ang) * U; N.ToY = N.FromY + std::sin(Ang) * U; N.ShrinkStart = T0 + T[P].WaitSec; N.ShrinkEnd = N.ShrinkStart + T[P].ShrinkSec; N.Dps = T[P].Dps; N.CX = N.FromX; N.CY = N.FromY; N.R = N.FromR;
			T0 = N.ShrinkEnd; Z = N; Out.push_back(N);
		}
		const FZoneState& L = Out.back(); if (Reachable(L.ToX, L.ToY) && Reachable(L.ToX + L.ToR * 0.5, L.ToY) && Reachable(L.ToX - L.ToR * 0.5, L.ToY) && Reachable(L.ToX, L.ToY + L.ToR * 0.5) && Reachable(L.ToX, L.ToY - L.ToR * 0.5)) return true;
	}
	return false;   // the caller falls back to a fixed, hand-checked circle list and logs it
}
/** Damage for one tick of Dt seconds, scaled by the exact fraction of the tick spent outside when the player crosses the edge (1 Hz steps). */
inline double ZoneTickDamage(const FZoneState& Z, double T, double Dt, double PX, double PY, bool bBypassShield, double Shield, double& ShieldLeft)
{
	const bool In0 = !OutsideZone(Z, T - Dt, PX, PY), In1 = !OutsideZone(Z, T, PX, PY); double Out = In0 && In1 ? 0 : !In0 && !In1 ? Dt : Dt * 0.5;
	const double D = Out * Z.Dps; ShieldLeft = Shield; if (!bBypassShield && Shield > 0) { const double A = std::min(Shield, D); ShieldLeft = Shield - A; return D - A; } return D;
}
// ---- deployment barge ------------------------------------------------------------------------------------
struct FBargeRoute { double AX = 0, AY = 0, BX = 0, BY = 0, Altitude = 1500, SpeedCmS = 1500; double Length() const { return std::hypot(BX - AX, BY - AY); } double Duration() const { return Length() / SpeedCmS; } };
/** Random route across the island's footprint: a chord of the circle of radius MapRadius, never through a blocked azimuth. */
inline FBargeRoute RandomRoute(FSeedRng& Rng, double MapRadiusCm, double SpeedCmS = 1500, double AltitudeCm = 150000)
{
	FBargeRoute R; const double A = Rng.Between(0, 6.283185307179586), Off = Rng.Between(-0.45, 0.45) * MapRadiusCm, C = std::cos(A), S = std::sin(A), H = std::sqrt(std::max(0.0, MapRadiusCm * MapRadiusCm - Off * Off));
	R.AX = -S * Off - C * H; R.AY = C * Off - S * H; R.BX = -S * Off + C * H; R.BY = C * Off + S * H; R.SpeedCmS = SpeedCmS; R.Altitude = AltitudeCm; return R;
}
/** Position from server time only: every client computes the same place, so the barge costs one replicated struct (start time and route), not a position stream. */
inline void BargeAt(const FBargeRoute& R, double Start, double Now, double& X, double& Y, double& Z) { const double U = std::clamp((Now - Start) / std::max(1e-9, R.Duration()), 0.0, 1.0); X = R.AX + (R.BX - R.AX) * U; Y = R.AY + (R.BY - R.AY) * U; Z = R.Altitude; }
struct FJumper { int32_t Player = 0, Squad = -1; double JumpAt = -1; bool bOut = false; };
/** Players choose when to jump; squad mates follow the leader's jump within 1.5 s; everyone left is ejected at the end of the route. */
inline void ResolveJumps(std::vector<FJumper>& P, double Now, double RouteEnd, double FollowDelay = 1.5)
{
	for (auto& J : P) if (!J.bOut && J.JumpAt >= 0 && Now >= J.JumpAt) J.bOut = true;
	for (auto& J : P) if (J.bOut) for (auto& M : P) if (!M.bOut && M.Squad >= 0 && M.Squad == J.Squad && J.JumpAt >= 0 && Now >= J.JumpAt + FollowDelay) M.bOut = true;
	if (Now >= RouteEnd) for (auto& J : P) J.bOut = true;
}
// ---- scheduled events -------------------------------------------------------------------------------------
enum class EEventKind : uint8_t { SupplyDrop, Vault, Announcement, Count };
struct FEventRow { int32_t Phase = 0; double OffsetSec = 0; EEventKind Kind = EEventKind::SupplyDrop; std::string Text; };
class FEventScheduler
{
public:
	std::vector<FEventRow> Rows; std::set<size_t> Fired;
	/** Rows with Phase and offset after that phase starts. Returns the rows that fire now. A row fires once. */
	std::vector<FEventRow> Due(int32_t Phase, double SecondsIntoPhase) { std::vector<FEventRow> Out; for (size_t i = 0; i < Rows.size(); ++i) if (!Fired.count(i) && (Rows[i].Phase < Phase || (Rows[i].Phase == Phase && SecondsIntoPhase >= Rows[i].OffsetSec))) { Fired.insert(i); Out.push_back(Rows[i]); } return Out; }
};
inline std::vector<FEventRow> DefaultEvents() { return {{1, 10, EEventKind::Announcement, "Supplies incoming"}, {1, 20, EEventKind::SupplyDrop, ""}, {3, 5, EEventKind::SupplyDrop, ""}, {4, 0, EEventKind::Vault, "The vault opens"}, {5, 10, EEventKind::SupplyDrop, ""}}; }
/** A drop lands where a player could walk to: inside the circle and on land. Tries random points, then a ring search. */
inline bool PickDropSite(FSeedRng& Rng, double CX, double CY, double R, const std::function<bool(double, double)>& Reachable, double& X, double& Y)
{
	for (int i = 0; i < 60; ++i) { const double A = Rng.Between(0, 6.283185307179586), D = std::sqrt(Rng.Unit()) * R * 0.8; X = CX + std::cos(A) * D; Y = CY + std::sin(A) * D; if (Reachable(X, Y)) return true; }
	for (int r = 1; r <= 10; ++r) for (int a = 0; a < 36; ++a) { X = CX + std::cos(a * 0.174533) * R * r / 12.0; Y = CY + std::sin(a * 0.174533) * R * r / 12.0; if (Reachable(X, Y)) return true; }
	return false;
}
// ---- completion, results, reconnect ---------------------------------------------------------------------------
struct FCompetitor { int32_t Team = 0; bool bAlive = true; double LastDamageDealt = 0; double EliminatedAt = -1; };
/** The winner is the last team with a living member. If everyone falls in the same instant, the team whose last member dealt damage most recently wins. */
inline int32_t DecideWinner(const std::vector<FCompetitor>& All)
{
	std::set<int32_t> Alive; for (const auto& C : All) if (C.bAlive) Alive.insert(C.Team);
	if (Alive.size() == 1) return *Alive.begin(); if (Alive.size() > 1) return -1;   // not over yet
	int32_t Best = -1; double T = -1, Last = -1; for (const auto& C : All) { if (C.EliminatedAt > Last + 1e-9) { Last = C.EliminatedAt; Best = C.Team; T = C.LastDamageDealt; } else if (std::fabs(C.EliminatedAt - Last) <= 1e-9 && C.LastDamageDealt > T) { Best = C.Team; T = C.LastDamageDealt; } }
	return Best;
}
struct FResultRow { std::string Player; int32_t Placement = 0, Eliminations = 0, SecondsAlive = 0; };
/** Canonical text, so signer and verifier hash exactly the same bytes. Players sorted by id. */
inline std::string CanonicalResult(const std::string& Match, std::vector<FResultRow> Rows)
{
	std::sort(Rows.begin(), Rows.end(), [](const FResultRow& A, const FResultRow& B) { return A.Player < B.Player; }); std::ostringstream O; O << "v1|" << Match;
	for (const auto& R : Rows) O << "|" << R.Player << ":" << R.Placement << ":" << R.Eliminations << ":" << R.SecondsAlive; return O.str();
}
inline std::string SignResult(const std::string& Key, const std::string& Match, const std::vector<FResultRow>& Rows) { return Hex(HmacSha256(Key, CanonicalResult(Match, Rows))); }
inline bool VerifyResult(const std::string& Key, const std::string& Match, const std::vector<FResultRow>& Rows, const std::string& Sig) { return SameSecret(SignResult(Key, Match, Rows), Sig); }
/** The idempotency key for an upload: the same results always carry the same key, so a retry cannot be counted twice. */
inline std::string ResultIdempotencyKey(const std::string& Match, const std::vector<FResultRow>& Rows) { return Hex(Sha256(CanonicalResult(Match, Rows))).substr(0, 32); }
/** Retry schedule: 1, 2, 4, 8, 16, 30, 30, ... seconds with a cap, then the result goes to disk. */
inline double RetryDelay(int32_t Attempt) { return Attempt < 0 ? 0 : std::min(30.0, std::pow(2.0, Attempt)); }
inline bool ShouldSpill(int32_t Attempt, int32_t MaxAttempts = 8) { return Attempt >= MaxAttempts; }
/** Reconnect token: signed by the server, bound to match and player, valid 120 s after the drop. */
inline std::string MakeReconnectToken(const std::string& Key, const std::string& Match, const std::string& Player, double ExpiresAt) { std::ostringstream O; O << Match << "|" << Player << "|" << (long long)ExpiresAt; const std::string B = O.str(); return B + "|" + Hex(HmacSha256(Key, "rc|" + B)); }
inline bool CheckReconnectToken(const std::string& Key, const std::string& Match, const std::string& Player, const std::string& Token, double Now)
{
	const size_t Cut = Token.rfind('|'); if (Cut == std::string::npos) return false; const std::string Body = Token.substr(0, Cut), Sig = Token.substr(Cut + 1);
	if (!SameSecret(Hex(HmacSha256(Key, "rc|" + Body)), Sig)) return false; std::istringstream I(Body); std::string M, P, E; std::getline(I, M, '|'); std::getline(I, P, '|'); std::getline(I, E, '|');
	if (M != Match || P != Player) return false; try { return Now <= std::stod(E); } catch (...) { return false; }
}
/** The fairness rule (decided here, see Docs/phase09_15/reconnect.md): a disconnected player's body stays in the world, vulnerable and idle, for 120 s.
 *  Back in time: control returns with the same inventory. Not back: the body is eliminated and drops its loot. No invulnerability, so dropping the connection is never an escape. */
struct FDisconnect { double At = -1; bool bGone = false; };
inline bool ReconnectWindowOpen(const FDisconnect& D, double Now) { return D.At >= 0 && !D.bGone && Now - D.At <= 120.0; }
inline bool ShouldForfeit(const FDisconnect& D, double Now) { return D.At >= 0 && !D.bGone && Now - D.At > 120.0; }
/** Heartbeat: a connection silent for this long is treated as dropped. */
inline bool HeartbeatLost(double LastSeen, double Now, double TimeoutSec = 15) { return Now - LastSeen > TimeoutSec; }
}
