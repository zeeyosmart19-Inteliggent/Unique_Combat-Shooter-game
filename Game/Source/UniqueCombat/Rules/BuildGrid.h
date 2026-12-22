// UNIQUE COMBAT - Phase 12. Engine-free building: grid, packed pieces, placement and snapping, support distance with a time budget, damage, editing.
// AUTHORITY ROLE: SERVER owns FBuildWorld. Clients predict ghosts with the same placement rules and reconcile with sequence ids.
// This supersedes the edge-adjacency FStructure in Rules/Building.h for new code; the Unreal layer migrates to it (Docs/phase09_15/README.md).
#pragma once
#include "Rules/Building.h"
#include <algorithm>
#include <array>
#include <cmath>
#include <cstdint>
#include <deque>
#include <functional>
#include <map>
#include <optional>
#include <set>
#include <tuple>
#include <vector>
namespace UCRules {
namespace BG {
constexpr double Cell = 400.0, Level = 300.0;   // cm
enum class EType : uint8_t { Floor, Wall, Ramp, Roof, Count };
enum class ETier : uint8_t { Timber, Stone, Metal };
/** Wall edge: 0 north (-y), 1 east (+x), 2 south (+y), 3 west (-x). Ramp: direction it rises toward. Others: unused. */
struct FKey { int16_t X = 0, Y = 0, Z = 0; EType Type = EType::Floor; uint8_t Rot = 0;
	bool operator<(const FKey& O) const { return std::tie(X, Y, Z, Type, Rot) < std::tie(O.X, O.Y, O.Z, O.Type, O.Rot); }
	bool operator==(const FKey& O) const { return !(*this < O) && !(O < *this); } };
/** The wire form: 12 bytes. Rotation 2 bits, tier 2 bits, health bucket 4 bits, owner 16 bits. */
struct FPiece { FKey K; ETier Tier = ETier::Timber; uint8_t HealthBucket = 15; uint16_t Owner = 0; double PlacedAt = 0; };
inline std::array<uint8_t, 12> Pack(const FPiece& P)
{
	std::array<uint8_t, 12> B{}; const auto W16 = [&](int o, uint16_t v) { B[o] = (uint8_t)v; B[o + 1] = (uint8_t)(v >> 8); };
	W16(0, (uint16_t)P.K.X); W16(2, (uint16_t)P.K.Y); W16(4, (uint16_t)P.K.Z); B[6] = (uint8_t)P.K.Type; B[7] = (uint8_t)((P.K.Rot & 3) | ((uint8_t)P.Tier << 2) | (P.HealthBucket << 4)); W16(8, P.Owner); return B;
}
inline std::optional<FPiece> Unpack(const std::array<uint8_t, 12>& B)
{
	FPiece P; P.K.X = (int16_t)(B[0] | (B[1] << 8)); P.K.Y = (int16_t)(B[2] | (B[3] << 8)); P.K.Z = (int16_t)(B[4] | (B[5] << 8));
	if (B[6] >= (uint8_t)EType::Count || (B[7] >> 2 & 3) > 2 || B[10] || B[11]) return std::nullopt;
	P.K.Type = (EType)B[6]; P.K.Rot = B[7] & 3; P.Tier = (ETier)(B[7] >> 2 & 3); P.HealthBucket = B[7] >> 4; P.Owner = (uint16_t)(B[8] | (B[9] << 8)); return P;
}
inline int16_t CellOfCm(double V) { return (int16_t)std::floor(V / Cell); }
inline int16_t LevelOfCm(double Z) { return (int16_t)std::floor(Z / Level); }
constexpr int DX[4] = {0, 1, 0, -1}, DY[4] = {-1, 0, 1, 0};
/** Walls are stored on their north or west edge so a shared edge has one key. East of (x,y) becomes west of (x+1,y). */
inline FKey Canon(FKey K) { if (K.Type != EType::Wall) { if (K.Type != EType::Ramp) K.Rot = 0; return K; } if (K.Rot == 1) { ++K.X; K.Rot = 3; } else if (K.Rot == 2) { ++K.Y; K.Rot = 0; } return K; }
/** The two cells a wall stands between. */
inline std::array<std::pair<int16_t, int16_t>, 2> WallCells(const FKey& K) { return {{{K.X, K.Y}, {(int16_t)(K.X + (K.Rot == 3 ? -1 : 0)), (int16_t)(K.Y + (K.Rot == 0 ? -1 : 0))}}}; }
struct FRules { int32_t MaxSupportCells = 3; int32_t MaxZ = 20, MaxXY = 200; int32_t MaxPerPlayer = 800; int32_t MaxTotal = 3000; };
enum class EPlace : uint8_t { Ok, Occupied, OutOfWorld, Unsupported, BadType, NoBuildZone, PlayerInside, Stale, RateLimited, OverCap };
class FWorld
{
public:
	FRules R; std::function<bool(const FKey&)> bBlocked = [](const FKey&) { return false; };   // no-build volumes
	std::map<FKey, FPiece> Pieces; std::map<uint16_t, int32_t> PerOwner; int64_t Evicted = 0;
	bool Has(FKey K) const { return Pieces.count(Canon(K)) > 0; }
	bool IsAnchor(const FKey& K) const { return K.Z == 0; }
	bool InRange(const FKey& K) const { return std::abs(K.X) <= R.MaxXY && std::abs(K.Y) <= R.MaxXY && K.Z >= 0 && K.Z <= R.MaxZ; }
	/** Pieces that carry this one. Cost 0 is a vertical or wall link; cost 1 is one more cell of horizontal span. */
	std::vector<std::pair<FKey, int>> Links(const FKey& K) const
	{
		std::vector<std::pair<FKey, int>> Out; const auto Add = [&](FKey N, int C) { N = Canon(N); if (Pieces.count(N) && !(N == K)) Out.push_back({N, C}); };
		const auto Flat = [&](EType T, int16_t X, int16_t Y, int16_t Z, uint8_t Rot = 0) { FKey N; N.X = X; N.Y = Y; N.Z = Z; N.Type = T; N.Rot = Rot; return N; };
		if (K.Type == EType::Wall)
		{
			for (auto [cx, cy] : WallCells(K)) for (EType T : {EType::Floor, EType::Roof}) { Add(Flat(T, cx, cy, K.Z), 0); Add(Flat(T, cx, cy, (int16_t)(K.Z + 1), 0), 0); }
			for (uint8_t r = 0; r < 4; ++r) for (auto [cx, cy] : WallCells(K)) { FKey N; N.X = cx; N.Y = cy; N.Z = K.Z; N.Type = EType::Wall; N.Rot = r; Add(N, 0); }
			for (int16_t dz : {-1, 1}) { FKey N = K; N.Z = (int16_t)(K.Z + dz); Add(N, 0); }
			for (uint8_t r = 0; r < 4; ++r) for (auto [cx, cy] : WallCells(K)) for (int16_t dz : {0, 1}) Add(Flat(EType::Ramp, cx, cy, (int16_t)(K.Z + dz), r), 0);
		}
		else
		{
			for (int d = 0; d < 4; ++d) for (EType T : {EType::Floor, EType::Roof}) Add(Flat(T, (int16_t)(K.X + DX[d]), (int16_t)(K.Y + DY[d]), K.Z), 1);
			for (int d = 0; d < 4; ++d) for (uint8_t r = 0; r < 4; ++r) Add(Flat(EType::Ramp, (int16_t)(K.X + DX[d]), (int16_t)(K.Y + DY[d]), K.Z, r), 1);
			for (int d = 0; d < 4; ++d) { FKey W; W.X = K.X; W.Y = K.Y; W.Type = EType::Wall; W.Rot = (uint8_t)d; for (int16_t z : {(int16_t)K.Z, (int16_t)(K.Z - 1)}) { W.Z = z; Add(W, 0); } }
		}
		return Out;
	}
	/** Smallest support cost from this key to the ground, or -1. Considers only existing pieces (the key itself may be new). */
	int SupportCost(const FKey& K) const
	{
		if (IsAnchor(K)) return 0;
		std::map<FKey, int> D; std::deque<FKey> Q; D[K] = 0; Q.push_back(K);
		while (!Q.empty()) { const FKey C = Q.front(); Q.pop_front(); const int Dc = D[C];
			for (auto& [N, Cost] : Links(C)) { const int Nd = Dc + Cost; if (Nd > R.MaxSupportCells) continue; if (IsAnchor(N)) return Nd; const auto It = D.find(N); if (It == D.end() || Nd < It->second) { D[N] = Nd; if (Cost == 0) Q.push_front(N); else Q.push_back(N); } } }
		return -1;
	}
	/** Whether a key may stand there (geometry only, no ownership). */
	EPlace Check(FKey K) const
	{
		if ((uint8_t)K.Type >= (uint8_t)EType::Count || K.Rot > 3) return EPlace::BadType; K = Canon(K);
		if (!InRange(K)) return EPlace::OutOfWorld; if (Pieces.count(K)) return EPlace::Occupied; if (bBlocked(K)) return EPlace::NoBuildZone;
		if (K.Type == EType::Ramp) { FKey Cell = K; Cell.Type = EType::Floor; Cell.Rot = 0; FKey Roof = Cell; Roof.Type = EType::Roof; if (Pieces.count(Cell) || Pieces.count(Roof)) return EPlace::Occupied; for (uint8_t r = 0; r < 4; ++r) { FKey Rp = K; Rp.Rot = r; if (Pieces.count(Rp)) return EPlace::Occupied; } }
		if (K.Type == EType::Floor || K.Type == EType::Roof) { FKey O = K; O.Type = K.Type == EType::Floor ? EType::Roof : EType::Floor; if (Pieces.count(O)) return EPlace::Occupied; for (uint8_t r = 0; r < 4; ++r) { FKey Rp = K; Rp.Type = EType::Ramp; Rp.Rot = r; if (Pieces.count(Rp)) return EPlace::Occupied; } }
		if (IsAnchor(K)) return EPlace::Ok;
		return Links(K).empty() ? EPlace::Unsupported : (SupportCost(K) >= 0 ? EPlace::Ok : EPlace::Unsupported);
	}
	EPlace Place(FKey K, uint16_t Owner, ETier Tier, double Now, std::vector<FKey>* Gone = nullptr)
	{
		const EPlace C = Check(K); if (C != EPlace::Ok) return C; K = Canon(K);
		if (PerOwner[Owner] >= R.MaxPerPlayer) { if (!EvictOldest(Owner, Gone)) return EPlace::OverCap; }
		if ((int32_t)Pieces.size() >= R.MaxTotal && !EvictOldest(-1, Gone)) return EPlace::OverCap;
		if (Check(K) != EPlace::Ok) return EPlace::Unsupported;   // eviction may have removed what carried it
		FPiece P; P.K = K; P.Tier = Tier; P.Owner = Owner; P.PlacedAt = Now; Pieces[K] = P; ++PerOwner[Owner]; return EPlace::Ok;
	}
	/** Removes a piece and everything that no longer reaches the ground within the span limit. Only the structure around the break is examined. */
	std::vector<FKey> Destroy(FKey K);
	/** Everything standing without support, found with one multi-source sweep from the ground. Used by the fuzz test and as the reference for the incremental job. */
	std::vector<FKey> Unsupported() const
	{
		std::map<FKey, int> D; std::deque<FKey> Q; for (const auto& [K, P] : Pieces) if (IsAnchor(K)) { D[K] = 0; Q.push_back(K); }
		while (!Q.empty()) { const FKey C = Q.front(); Q.pop_front(); const int Dc = D[C]; for (auto& [N, Cost] : Links(C)) { const int Nd = Dc + Cost; if (Nd > R.MaxSupportCells) continue; const auto It = D.find(N); if (It == D.end() || Nd < It->second) { D[N] = Nd; if (Cost == 0) Q.push_front(N); else Q.push_back(N); } } }
		std::vector<FKey> Out; for (const auto& [K, P] : Pieces) if (!D.count(K)) Out.push_back(K); return Out;
	}
private:
	bool EvictOldest(int32_t Owner, std::vector<FKey>* Gone)
	{
		const FPiece* Best = nullptr; for (const auto& [K, P] : Pieces) if ((Owner < 0 || P.Owner == Owner) && (!Best || P.PlacedAt < Best->PlacedAt)) Best = &P;
		if (!Best) return false; const FKey K = Best->K; for (const FKey& F : Destroy(K)) { ++Evicted; if (Gone) Gone->push_back(F); } return true;
	}
};
/** Resumable support recomputation: flood the connected structure around a removed piece, then sweep costs, a fixed number of node visits per call.
 *  A visit is a few microseconds; the Unreal layer sets VisitsPerCall from a 2 ms budget (about 400 on the target server CPU, to be measured). */
class FSupportJob
{
public:
	FSupportJob(const FWorld& W, const std::vector<FKey>& Seeds) : World(W) { for (const FKey& S : Seeds) Stack.push_back(S); }
	bool Done() const { return Phase == 2; }
	/** Returns true when finished. Visits counted against Budget. */
	bool Step(int Budget)
	{
		while (Budget > 0 && Phase == 0) { if (Stack.empty()) { Phase = 1; for (const FKey& K : Comp) if (World.IsAnchor(K)) { D[K] = 0; Q.push_back(K); } break; }
			const FKey C = Stack.back(); Stack.pop_back(); --Budget; if (!World.Pieces.count(C) || !Comp.insert(C).second) continue; for (auto& [N, Cost] : World.Links(C)) { (void)Cost; Stack.push_back(N); } }
		while (Budget > 0 && Phase == 1) { if (Q.empty()) { for (const FKey& K : Comp) if (!D.count(K)) Fallen.push_back(K); Phase = 2; break; }
			const FKey C = Q.front(); Q.pop_front(); --Budget; const int Dc = D[C]; for (auto& [N, Cost] : World.Links(C)) { const int Nd = Dc + Cost; if (Nd > World.R.MaxSupportCells || !Comp.count(N)) continue; const auto It = D.find(N); if (It == D.end() || Nd < It->second) { D[N] = Nd; if (Cost == 0) Q.push_front(N); else Q.push_back(N); } } }
		return Phase == 2;
	}
	std::vector<FKey> Fallen; int Visits = 0;
private:
	const FWorld& World; int Phase = 0; std::vector<FKey> Stack; std::set<FKey> Comp; std::map<FKey, int> D; std::deque<FKey> Q;
};
inline std::vector<FKey> FWorld::Destroy(FKey K)
{
	K = Canon(K); std::vector<FKey> Out; const auto It = Pieces.find(K); if (It == Pieces.end()) return Out;
	std::vector<FKey> Seeds; for (auto& [N, C] : Links(K)) { (void)C; Seeds.push_back(N); }
	--PerOwner[It->second.Owner]; Pieces.erase(It); Out.push_back(K);
	FSupportJob J(*this, Seeds); while (!J.Step(1 << 20)) {}
	for (const FKey& F : J.Fallen) { const auto I = Pieces.find(F); if (I != Pieces.end()) { --PerOwner[I->second.Owner]; Pieces.erase(I); Out.push_back(F); } }
	return Out;
}
/** Fallen pieces leave one every 0.1 s, nearest the break first, so a collapse reads as a collapse. */
struct FCollapseQueue
{
	std::deque<FKey> Todo; double Next = 0, Gap = 0.1;
	void Start(std::vector<FKey> Fallen, double CX, double CY, double Now) { std::sort(Fallen.begin(), Fallen.end(), [&](const FKey& A, const FKey& B) { return std::hypot(A.X - CX, A.Y - CY) + A.Z * 0.01 < std::hypot(B.X - CX, B.Y - CY) + B.Z * 0.01; }); Todo.assign(Fallen.begin(), Fallen.end()); Next = Now; }
	std::vector<FKey> Pop(double Now) { std::vector<FKey> Out; while (!Todo.empty() && Now + 1e-9 >= Next) { Out.push_back(Todo.front()); Todo.pop_front(); Next += Gap; } return Out; }
};
// ---- damage ----------------------------------------------------------------------------------------------
enum class EHit : uint8_t { Bullet, Pickaxe, Explosive, Vehicle };
inline float PieceMaxHp(ETier T) { return T == ETier::Timber ? 100.f : T == ETier::Stone ? 150.f : 200.f; }
constexpr double BuildUpSeconds = 5.0;
inline float HpDuringBuildUp(ETier T, double Elapsed) { return PieceMaxHp(T) * (float)(0.4 + 0.6 * std::clamp(Elapsed / BuildUpSeconds, 0.0, 1.0)); }
/** Pickaxe x2, explosive x3, bullets x1, vehicles by speed (m/s): nothing below 5 m/s, then one point of damage per m/s per 10 percent of max health, capped at a full piece. */
inline float StructureDamage(float Base, EHit H, float SpeedMs, ETier T)
{
	if (!(Base >= 0) || !std::isfinite(Base)) return 0;
	switch (H) { case EHit::Bullet: return Base; case EHit::Pickaxe: return Base * 2.f; case EHit::Explosive: return Base * 3.f;
		case EHit::Vehicle: return SpeedMs < 5.f || !std::isfinite(SpeedMs) ? 0.f : std::min(PieceMaxHp(T), PieceMaxHp(T) * 0.1f * (SpeedMs - 4.f)); }
	return 0;
}
/** 0..15 over the net instead of a float; 0 only when destroyed. */
inline uint8_t HealthBucket(float Hp, float Max) { if (Hp <= 0 || Max <= 0) return 0; return (uint8_t)std::clamp((int)std::ceil(Hp / Max * 15.f), 1, 15); }
constexpr bool RepairEnabled = false;   // repair is not part of this game; ServerRepair does not exist
// ---- editing ----------------------------------------------------------------------------------------------
/** 3x3 grid on a wall or floor, bit = row * 3 + column, set = cut out. Valid when something solid remains and what remains is one connected piece. */
inline bool EditValid(uint16_t Mask)
{
	if (Mask > 0x1FF) return false; const uint16_t Solid = (~Mask) & 0x1FF; if (!Solid) return false;
	int Start = __builtin_ctz(Solid); uint16_t Seen = 1u << Start; std::vector<int> St = {Start};
	while (!St.empty()) { const int C = St.back(); St.pop_back(); const int r = C / 3, c = C % 3; const int N[4][2] = {{r - 1, c}, {r + 1, c}, {r, c - 1}, {r, c + 1}};
		for (auto& n : N) { if (n[0] < 0 || n[0] > 2 || n[1] < 0 || n[1] > 2) continue; const int I = n[0] * 3 + n[1]; if ((Solid >> I & 1) && !(Seen >> I & 1)) { Seen |= 1u << I; St.push_back(I); } } }
	return Seen == Solid;
}
/** Row 0 is the top. Quick-edit shapes; anything else valid is Custom. */
enum class EVariant : uint8_t { Solid, Window, Door, Arch, TopCut, BottomCut, Custom, Invalid };
constexpr uint16_t QuickMask(EVariant V) { return V == EVariant::Window ? 0x010 : V == EVariant::Door ? 0x090 : V == EVariant::Arch ? 0x1D0 : V == EVariant::TopCut ? 0x007 : V == EVariant::BottomCut ? 0x1C0 : 0; }
inline EVariant VariantOf(uint16_t Mask)
{
	if (!EditValid(Mask)) return EVariant::Invalid;
	for (EVariant V : {EVariant::Solid, EVariant::Window, EVariant::Door, EVariant::Arch, EVariant::TopCut, EVariant::BottomCut}) if (QuickMask(V) == Mask) return V;
	return EVariant::Custom;
}
inline uint16_t MirrorMask(uint16_t M) { uint16_t O = 0; for (int r = 0; r < 3; ++r) for (int c = 0; c < 3; ++c) if (M >> (r * 3 + c) & 1) O |= 1u << (r * 3 + (2 - c)); return O; }
/** Reset gives back the full piece. Edits are free of cost and cannot be used to heal: health is kept. */
constexpr uint16_t ResetMask() { return 0; }
}   // namespace BG
}
