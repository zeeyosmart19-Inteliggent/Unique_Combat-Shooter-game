// UNIQUE COMBAT - Phase 11. Engine-free harvesting: stages, weak spots, tool validation, material pools and scalable foliage state.
// AUTHORITY ROLE: SERVER decides every hit. Clients send "I swung" and see effects from the replicated stage only.
#pragma once
#include "Rules/Building.h"
#include "Rules/Crypto.h"
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <map>
#include <set>
#include <vector>
namespace UCRules {
constexpr int32_t MaterialPoolMax = 999;
constexpr double ToolReachCm = 250.0;
/** What one resource type is worth. Rows come from Content-Data/harvest/harvestables.csv (DataTable DT_Harvestables). */
struct FHarvestRow { int32_t Id = 0; EMaterial Material = EMaterial::Timber; float MaxHealth = 100; int32_t TotalYield = 50; int32_t Stages = 4; int32_t MinToolTier = 0; float WeakSpotRadiusDeg = 12; };
/** Stage 0 is whole; each stage is a quarter of health taken (Stages = 4 gives 0..3, then removed). Reported as uint8 over the net. */
inline uint8_t StageOf(float Health, float Max, int32_t Stages) { if (Health <= 0.f) return (uint8_t)Stages; const float Lost = 1.f - Health / std::max(1.f, Max); return (uint8_t)std::min<int32_t>(Stages - 1, (int32_t)std::floor(Lost * Stages)); }
/** Yield grows slightly faster at the end: the last stage pays out a bonus so finishing an object feels good. Total over all hits equals TotalYield exactly. */
struct FHarvestState { float Health = 0; int32_t Paid = 0; uint8_t Stage = 0; bool bGone = false; };
inline FHarvestState Fresh(const FHarvestRow& R) { FHarvestState S; S.Health = R.MaxHealth; return S; }
/** Weak spot for a stage: an angle around the object that changes every stage, from the match seed, so it cannot be memorised. Degrees 0..360. */
inline double WeakSpotAngle(uint64_t Seed, int32_t ObjectId, uint8_t Stage) { FSeedRng R(Seed ^ ((uint64_t)ObjectId * 0x9e3779b97f4a7c15ULL) ^ ((uint64_t)Stage << 56)); return R.Between(0, 360); }
inline bool HitWeakSpot(double HitAngleDeg, double SpotDeg, double RadiusDeg) { double D = std::fabs(std::fmod(HitAngleDeg - SpotDeg, 360.0)); if (D > 180.0) D = 360.0 - D; return std::isfinite(D) && D <= RadiusDeg; }
struct FHarvestHit { int32_t Yield = 0; bool bWeak = false, bDestroyed = false, bRejected = false; uint8_t NewStage = 0; };
/** Applies one validated swing. Tool tier too low means the swing does nothing (no yield, no damage). */
inline FHarvestHit ApplyHarvest(const FHarvestRow& R, FHarvestState& S, float ToolDamage, int32_t ToolTier, uint64_t Seed, double HitAngleDeg)
{
	FHarvestHit Out; Out.NewStage = S.Stage;
	if (S.bGone || !(ToolDamage > 0) || !std::isfinite(ToolDamage) || ToolTier < R.MinToolTier) { Out.bRejected = true; return Out; }
	Out.bWeak = HitWeakSpot(HitAngleDeg, WeakSpotAngle(Seed, R.Id, S.Stage), R.WeakSpotRadiusDeg);
	const float D = ToolDamage * (Out.bWeak ? 2.f : 1.f), Before = S.Health;
	Out.Yield = HarvestYield(Before, R.MaxHealth, D, R.TotalYield); S.Paid += Out.Yield;
	S.Health = std::max(0.f, S.Health - D);
	if (S.Health <= 0.f) { Out.bDestroyed = true; S.bGone = true; const int32_t Rest = R.TotalYield - S.Paid; Out.Yield += Rest; S.Paid += Rest; }   // rounding never loses the last points
	S.Stage = StageOf(S.Health, R.MaxHealth, R.Stages); Out.NewStage = S.Stage; return Out;
}
/** Material pool: adds up to 999 and returns the overflow, so the HUD can say "pool full". */
inline int32_t AddToPool(int32_t& Pool, int32_t N) { const int32_t Room = std::max(0, MaterialPoolMax - Pool), G = std::min(std::max(0, N), Room); Pool += G; return std::max(0, N) - G; }

/** The tool. Reach is measured by the server from the pawn, swings are limited by time, and the third swing of a combo hits harder. */
struct FToolRules { double ReachCm = ToolReachCm; double MinInterval = 0.42, ComboWindow = 0.9; float BaseDamage = 20; float ComboFinisher = 1.5f; };
struct FToolState { double LastSwing = -10; int32_t Combo = 0; };
enum class ESwing : uint8_t { Ok, TooFar, TooSoon, BadInput };
inline ESwing ValidateSwing(FToolState& T, double Now, double DistanceCm, const FToolRules& R, float& Damage)
{
	if (!std::isfinite(DistanceCm) || DistanceCm < 0 || !std::isfinite(Now)) return ESwing::BadInput;
	if (Now - T.LastSwing < R.MinInterval - 1e-9) return ESwing::TooSoon;
	if (DistanceCm > R.ReachCm) return ESwing::TooFar;
	T.Combo = (Now - T.LastSwing <= R.ComboWindow) ? T.Combo + 1 : 1; if (T.Combo > 3) T.Combo = 1; T.LastSwing = Now;
	Damage = R.BaseDamage * (T.Combo == 3 ? R.ComboFinisher : 1.f); return ESwing::Ok;
}
/** Tool cosmetics never change numbers. Only the tier does (which materials can be cut). */
struct FToolSkin { int32_t SkinId = 0; int32_t Tier = 0; };
inline float ToolDamageFor(const FToolSkin&, const FToolRules& R) { return R.BaseDamage; }

// ---- foliage at scale -------------------------------------------------------------------------------------
/** Stable id: grid cell plus the index inside the cell's instance list. The same on server and client because the cell contents are baked. */
inline uint64_t FoliageId(int32_t CellX, int32_t CellY, uint32_t Index) { return ((uint64_t)(uint16_t)CellX << 48) | ((uint64_t)(uint16_t)CellY << 32) | Index; }
inline int32_t FoliageCellX(uint64_t Id) { return (int16_t)(Id >> 48); }
inline int32_t FoliageCellY(uint64_t Id) { return (int16_t)(Id >> 32); }
inline uint32_t FoliageIndex(uint64_t Id) { return (uint32_t)Id; }
/** Damage stage per instance (compact: only damaged ones are stored) and a removed bit per instance, one cell at a time. */
class FFoliageCell
{
public:
	explicit FFoliageCell(uint32_t Count = 0) : N(Count), Removed((Count + 63) / 64, 0) {}
	uint32_t Num() const { return N; }
	bool IsRemoved(uint32_t I) const { return I < N && (Removed[I >> 6] >> (I & 63)) & 1; }
	uint8_t StageOfInstance(uint32_t I) const { const auto It = Damage.find(I); return It == Damage.end() ? 0 : It->second; }
	bool SetStage(uint32_t I, uint8_t Stage) { if (I >= N || IsRemoved(I)) return false; if (Stage == 0) Damage.erase(I); else Damage[I] = Stage; return true; }
	bool Remove(uint32_t I) { if (I >= N || IsRemoved(I)) return false; Removed[I >> 6] |= 1ULL << (I & 63); Damage.erase(I); ++Gone; return true; }
	uint32_t NumRemoved() const { return Gone; }
	/** Late join: everything a new client needs for this cell, as bytes. Cost is proportional to what changed, not to the cell size (damage list) plus N/8 bits for removals. */
	std::vector<uint8_t> Snapshot() const
	{
		std::vector<uint8_t> B; const auto U32 = [&](uint32_t V) { for (int i = 0; i < 4; ++i) B.push_back((uint8_t)(V >> (8 * i))); };
		U32(N); U32((uint32_t)Damage.size()); for (const auto& [I, S] : Damage) { U32(I); B.push_back(S); }
		for (uint64_t W : Removed) for (int i = 0; i < 8; ++i) B.push_back((uint8_t)(W >> (8 * i)));
		return B;
	}
	static bool Restore(const std::vector<uint8_t>& B, FFoliageCell& Out)
	{
		size_t P = 0; const auto U32 = [&](uint32_t& V) { if (P + 4 > B.size()) return false; V = 0; for (int i = 0; i < 4; ++i) V |= (uint32_t)B[P++] << (8 * i); return true; };
		uint32_t N = 0, D = 0; if (!U32(N) || !U32(D) || N > (1u << 20) || D > N) return false;
		FFoliageCell C(N); for (uint32_t k = 0; k < D; ++k) { uint32_t I; if (!U32(I) || P >= B.size() || I >= N) return false; C.Damage[I] = B[P++]; }
		if (B.size() - P != C.Removed.size() * 8) return false;
		for (auto& W : C.Removed) { W = 0; for (int i = 0; i < 8; ++i) W |= (uint64_t)B[P++] << (8 * i); }
		for (uint64_t W : C.Removed) C.Gone += (uint32_t)__builtin_popcountll(W);
		for (auto It = C.Damage.begin(); It != C.Damage.end();) if (C.IsRemoved(It->first)) It = C.Damage.erase(It); else ++It;
		Out = C; return true;
	}
private:
	uint32_t N, Gone = 0; std::vector<uint64_t> Removed; std::map<uint32_t, uint8_t> Damage;
};
/** Removals within one tick leave as one message, not one per tree; duplicates collapse. */
class FRemovalBuffer
{
public:
	bool Push(uint64_t Id) { return Pending.insert(Id).second; }
	std::vector<uint64_t> Flush(size_t MaxPerMessage = 256) { std::vector<uint64_t> Out; for (auto It = Pending.begin(); It != Pending.end() && Out.size() < MaxPerMessage;) { Out.push_back(*It); It = Pending.erase(It); } return Out; }
	size_t Num() const { return Pending.size(); }
private:
	std::set<uint64_t> Pending;
};
/** Effect budget: at most Max destruction effects alive at once; the rest are skipped, never queued. */
struct FEffectBudget { int32_t Max = 24, Live = 0; bool TryStart() { if (Live >= Max) return false; ++Live; return true; } void End() { if (Live > 0) --Live; } };
}
