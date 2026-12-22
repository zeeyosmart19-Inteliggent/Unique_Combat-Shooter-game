// UNIQUE COMBAT - Phase 14. Engine-free network planning: spatial relevancy, update rates, adaptive rate, quantization, remote smoothing, state hashes, input replay, metrics text.
// AUTHORITY ROLE: SERVER decides what each client receives. The numbers here are the contract the Replication Graph (Net/UCReplicationGraph) implements.
// Everything measured in tests is a MODEL of traffic, not a network measurement. Real numbers need a dedicated server with clients (Docs/net/).
#pragma once
#include "Rules/Crypto.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <deque>
#include <functional>
#include <map>
#include <set>
#include <string>
#include <vector>
namespace UCRules {
enum class ENetClass : uint8_t { Pawn, Loot, Vehicle, BuildState, Projectile, GameState, Count };
/** Relevancy radius in cm by class. GameState is always relevant (radius < 0). Building state replicates through one actor and is also always relevant. */
inline double RelevancyRadius(ENetClass C) { switch (C) { case ENetClass::Pawn: return 15000; case ENetClass::Loot: return 6000; case ENetClass::Vehicle: return 25000; case ENetClass::Projectile: return 20000; default: return -1; } }
/** Updates per second by class and distance. Pawns: 30 inside 50 m, 10 beyond. Loot 2, building state 1. */
inline double UpdateHz(ENetClass C, double DistanceCm) { switch (C) { case ENetClass::Pawn: return DistanceCm <= 5000 ? 30 : 10; case ENetClass::Loot: return 2; case ENetClass::BuildState: return 1; case ENetClass::Vehicle: return DistanceCm <= 5000 ? 30 : 15; case ENetClass::Projectile: return 30; default: return 10; } }
struct FNetActor { int32_t Id = 0; ENetClass Class = ENetClass::Pawn; double X = 0, Y = 0; bool bDormant = false; };
/** Grid of 50 m cells. Query returns what one viewer should receive; brute force and grid must agree. */
class FRelevancyGrid
{
public:
	static constexpr double CellCm = 5000;
	void Add(const FNetActor& A) { Actors[A.Id] = A; Cells[Key(A.X, A.Y)].insert(A.Id); }
	void Remove(int32_t Id) { const auto It = Actors.find(Id); if (It == Actors.end()) return; Cells[Key(It->second.X, It->second.Y)].erase(Id); Actors.erase(It); }
	void Move(int32_t Id, double X, double Y) { auto It = Actors.find(Id); if (It == Actors.end()) return; Cells[Key(It->second.X, It->second.Y)].erase(Id); It->second.X = X; It->second.Y = Y; Cells[Key(X, Y)].insert(Id); }
	void SetDormant(int32_t Id, bool b) { const auto It = Actors.find(Id); if (It != Actors.end()) It->second.bDormant = b; }
	std::vector<int32_t> Query(double VX, double VY, const std::function<bool(const FNetActor&)>& Occluded = nullptr) const
	{
		std::vector<int32_t> Out; const double MaxR = 25000; const int R = (int)std::ceil(MaxR / CellCm), CX = Cx(VX), CY = Cx(VY);
		for (const auto& [Id, A] : Actors) if (RelevancyRadius(A.Class) < 0) Out.push_back(Id);
		for (int x = CX - R; x <= CX + R; ++x) for (int y = CY - R; y <= CY + R; ++y) { const auto It = Cells.find(Pack(x, y)); if (It == Cells.end()) continue;
			for (int32_t Id : It->second) { const FNetActor& A = Actors.at(Id); const double Rad = RelevancyRadius(A.Class); if (Rad < 0 || A.bDormant) continue; if (std::hypot(A.X - VX, A.Y - VY) > Rad) continue; if (Occluded && Occluded(A)) continue; Out.push_back(Id); } }
		std::sort(Out.begin(), Out.end()); return Out;
	}
	std::vector<int32_t> QueryBrute(double VX, double VY) const { std::vector<int32_t> Out; for (const auto& [Id, A] : Actors) { const double R = RelevancyRadius(A.Class); if (R < 0 || (!A.bDormant && std::hypot(A.X - VX, A.Y - VY) <= R)) Out.push_back(Id); } std::sort(Out.begin(), Out.end()); return Out; }
	size_t Num() const { return Actors.size(); }
private:
	static int Cx(double V) { return (int)std::floor(V / CellCm); }
	static uint64_t Pack(int x, int y) { return ((uint64_t)(uint32_t)x << 32) | (uint32_t)y; }
	static uint64_t Key(double X, double Y) { return Pack(Cx(X), Cx(Y)); }
	std::map<int32_t, FNetActor> Actors; std::map<uint64_t, std::set<int32_t>> Cells;
};
/** Scales every update rate between 1.0 and 0.4 from the connection's measured round trip, loss and bandwidth headroom. Never below what a shooter needs for pawns (10 Hz). */
inline double AdaptiveScale(double RttMs, double LossPct, double HeadroomFraction)
{
	double S = 1.0; if (RttMs > 120) S -= std::min(0.3, (RttMs - 120) / 400.0); if (LossPct > 2) S -= std::min(0.2, (LossPct - 2) / 20.0); if (HeadroomFraction < 0.3) S -= std::min(0.3, (0.3 - HeadroomFraction));
	return std::clamp(S, 0.4, 1.0);
}
inline double ScaledHz(ENetClass C, double DistanceCm, double Scale) { const double Hz = UpdateHz(C, DistanceCm) * Scale; return C == ENetClass::Pawn ? std::max(10.0, Hz) : std::max(1.0, Hz); }
/** Position in cm sent as 1 cm steps inside +-327 m range per 16 bits would be too small for an 8 km map, so positions go as 3 x 24-bit at 1 cm; angles as 16 bits. */
inline int32_t QuantizeCm(double V) { return (int32_t)std::lround(std::clamp(V, -8388607.0, 8388607.0)); }
inline uint16_t QuantizeAngle(double Deg) { double D = std::fmod(Deg, 360.0); if (D < 0) D += 360.0; return (uint16_t)std::lround(D / 360.0 * 65535.0); }
inline double DequantizeAngle(uint16_t Q) { return Q / 65535.0 * 360.0; }
inline double AngleError(double A, double B) { double D = std::fabs(std::fmod(A - B, 360.0)); return D > 180 ? 360 - D : D; }
/** Interpolation delay that grows with measured jitter (seconds): the model run in Docs/net/tuning.md showed a fixed 100 ms extrapolates half the time at 250 ms latency with heavy jitter. */
inline double AdaptiveInterpDelay(double JitterSec) { return std::clamp(0.05 + 2.0 * JitterSec, 0.1, 0.25); }
/** Remote players: snapshots are shown 100 ms late and blended; with no newer snapshot the last velocity carries on for at most 250 ms, then the player holds still. */
struct FSnap { double T = 0, X = 0, Y = 0, VX = 0, VY = 0; };
class FRemoteBuffer
{
public:
	double InterpDelay = 0.1, MaxExtrapolate = 0.25;
	void Push(const FSnap& S) { if (!Snaps.empty() && S.T <= Snaps.back().T) return; Snaps.push_back(S); while (Snaps.size() > 32) Snaps.pop_front(); }
	bool Sample(double Now, double& X, double& Y, bool* bExtrapolating = nullptr) const
	{
		if (Snaps.empty()) return false; const double T = Now - InterpDelay; if (bExtrapolating) *bExtrapolating = false;
		if (T <= Snaps.front().T) { X = Snaps.front().X; Y = Snaps.front().Y; return true; }
		for (size_t i = 1; i < Snaps.size(); ++i) if (T <= Snaps[i].T) { const FSnap &A = Snaps[i - 1], &B = Snaps[i]; const double U = (T - A.T) / std::max(1e-9, B.T - A.T); X = A.X + (B.X - A.X) * U; Y = A.Y + (B.Y - A.Y) * U; return true; }
		const FSnap& L = Snaps.back(); const double Dt = std::min(T - L.T, MaxExtrapolate); X = L.X + L.VX * Dt; Y = L.Y + L.VY * Dt; if (bExtrapolating) *bExtrapolating = true; return true;
	}
private:
	std::deque<FSnap> Snaps;
};
/** A hash over discrete state that must agree exactly between server and client: who is alive, health, shield and the number of building pieces near them. Sent every 5 s.
 *  Positions are NOT hashed (interpolation makes any rounding rule flip at its edges); they are compared with a tolerance by PositionDesync. */
struct FHashEntry { int32_t Id; int32_t Health, Shield; int32_t Alive; int32_t Pieces; };
inline std::string StateHash(std::vector<FHashEntry> E) { std::sort(E.begin(), E.end(), [](const FHashEntry& A, const FHashEntry& B) { return A.Id < B.Id; }); std::string S; for (const auto& e : E) S += std::to_string(e.Id) + ":" + std::to_string(e.Health) + "," + std::to_string(e.Shield) + "," + std::to_string(e.Alive) + "," + std::to_string(e.Pieces) + ";"; return Hex(Sha256(S)).substr(0, 16); }
/** True when a replicated position differs from the server's by more than the tolerance for its speed (cm): 300 cm plus half a second of travel. */
inline bool PositionDesync(double ServerX, double ServerY, double ClientX, double ClientY, double SpeedCmS) { return std::hypot(ServerX - ClientX, ServerY - ClientY) > 300.0 + 0.5 * SpeedCmS; }
/** Record and replay. Inputs per fixed step; the same inputs through the same step function must give the same end state. */
struct FInputFrame { uint32_t Step = 0; int8_t Fwd = 0, Right = 0; uint16_t YawQ = 0; uint8_t Buttons = 0; };
struct FInputLog
{
	std::vector<FInputFrame> Frames;
	void Record(const FInputFrame& F) { Frames.push_back(F); }
	std::string Serialize() const { std::string S; char B[64]; for (const auto& F : Frames) { std::snprintf(B, sizeof B, "%u,%d,%d,%u,%u\n", F.Step, F.Fwd, F.Right, F.YawQ, F.Buttons); S += B; } return S; }
	static bool Parse(const std::string& S, FInputLog& Out) { Out.Frames.clear(); size_t P = 0; while (P < S.size()) { const size_t E = S.find('\n', P); if (E == std::string::npos) return false; unsigned St, Y, Bt; int F, R; if (std::sscanf(S.substr(P, E - P).c_str(), "%u,%d,%d,%u,%u", &St, &F, &R, &Y, &Bt) != 5 || F < -1 || F > 1 || R < -1 || R > 1 || Y > 65535 || Bt > 255) return false; Out.Frames.push_back({St, (int8_t)F, (int8_t)R, (uint16_t)Y, (uint8_t)Bt}); P = E + 1; } return true; }
};
struct FSimPlayer { double X = 0, Y = 0, VX = 0, VY = 0; };
inline void StepSim(FSimPlayer& P, const FInputFrame& F, double Dt = 1.0 / 60) { const double Yaw = DequantizeAngle(F.YawQ) * 0.017453292519943295, Sp = 600 * (F.Buttons & 1 ? 1.5 : 1.0); const double TX = (std::cos(Yaw) * F.Fwd - std::sin(Yaw) * F.Right) * Sp, TY = (std::sin(Yaw) * F.Fwd + std::cos(Yaw) * F.Right) * Sp; P.VX += (TX - P.VX) * std::min(1.0, 10 * Dt); P.VY += (TY - P.VY) * std::min(1.0, 10 * Dt); P.X += P.VX * Dt; P.Y += P.VY * Dt; }
/** Prometheus text exposition for the /metrics endpoint. Names are lower snake case with the uc_ prefix; labels are quoted. */
class FMetricsText
{
public:
	void Gauge(const std::string& Name, double V, const std::string& Help = "", const std::string& Labels = "") { Add(Name, "gauge", V, Help, Labels); }
	void Counter(const std::string& Name, double V, const std::string& Help = "", const std::string& Labels = "") { Add(Name, "counter", V, Help, Labels); }
	std::string Render() const { return Text; }
private:
	void Add(const std::string& Name, const char* Type, double V, const std::string& Help, const std::string& Labels) { char B[48]; std::snprintf(B, sizeof B, "%.6g", V); if (!Help.empty() && !Seen.count(Name)) { Text += "# HELP " + Name + " " + Help + "\n# TYPE " + Name + " " + Type + "\n"; Seen.insert(Name); } Text += Name + (Labels.empty() ? "" : "{" + Labels + "}") + " " + B + "\n"; }
	std::string Text; std::set<std::string> Seen;
};
}
