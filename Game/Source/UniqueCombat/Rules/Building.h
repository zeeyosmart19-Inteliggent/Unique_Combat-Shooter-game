// UNIQUE COMBAT - Phases 11-12. Engine-free harvesting and construction rules.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <map>
#include <set>
#include <tuple>
#include <vector>
namespace UCRules {
enum class EMaterial : uint8_t { Timber, Stone, Alloy, Count };
constexpr int32_t MaterialCap = 500;
constexpr int32_t PieceCost = 10;
inline int32_t AddMaterial(int32_t Current, int32_t Gain) { return std::clamp(Current + std::max(0, Gain), 0, MaterialCap); }
/** Weak-point hits double damage to the object; yield is proportional to damage really dealt. */
inline int32_t HarvestYield(float ObjectHpBefore, float ObjectMaxHp, float HitDamage, int32_t TotalYield)
{
	if (ObjectMaxHp <= 0.f || ObjectHpBefore <= 0.f || HitDamage <= 0.f) return 0;
	const auto Given = [&](float Hp) { return (int32_t)std::floor(TotalYield * (1.f - std::max(0.f, Hp) / ObjectMaxHp) + 1e-4f); };
	return Given(ObjectHpBefore - HitDamage) - Given(ObjectHpBefore);
}
enum class EPiece : uint8_t { Floor, WallX, WallY, Ramp, Roof };
/** Cell key on the build grid. WallX is the cell's west edge, WallY its north edge, so shared walls have one key. */
struct FPieceKey
{
	int32_t X = 0, Y = 0, Z = 0; EPiece Type = EPiece::Floor;
	bool operator<(const FPieceKey& O) const { return std::tie(X, Y, Z, Type) < std::tie(O.X, O.Y, O.Z, O.Type); }
};
constexpr double CellXY = 400.0, CellZ = 300.0; // cm
inline int32_t CellOf(double V, double Size) { return (int32_t)std::floor(V / Size); }
inline float MaxHp(EMaterial M) { return M == EMaterial::Timber ? 160.f : M == EMaterial::Stone ? 280.f : 420.f; }
inline float BuildSeconds(EMaterial M) { return M == EMaterial::Timber ? 3.f : M == EMaterial::Stone ? 8.f : 14.f; }
/** Pieces start at 40% health and grow to full over the build time. */
inline float HpWhileBuilding(EMaterial M, float Elapsed) { return MaxHp(M) * (0.4f + 0.6f * std::clamp(Elapsed / BuildSeconds(M), 0.f, 1.f)); }

/** Structure graph: a piece stands while a chain of touching pieces reaches the ground. */
class FStructure
{
public:
	/** Fails if occupied or unsupported. */
	bool Place(const FPieceKey& K, bool bTouchesGround)
	{
		if (Pieces.count(K)) return false;
		if (!bTouchesGround && !HasNeighbour(K)) return false;
		Pieces[K] = bTouchesGround; return true;
	}
	/** Removes a piece and returns everything that collapses with it. */
	std::vector<FPieceKey> Destroy(const FPieceKey& K)
	{
		std::vector<FPieceKey> Fallen;
		if (!Pieces.erase(K)) return Fallen;
		std::set<FPieceKey> Held; std::vector<FPieceKey> Open;
		for (const auto& P : Pieces) if (P.second) { Held.insert(P.first); Open.push_back(P.first); }
		while (!Open.empty())
		{
			const FPieceKey C = Open.back(); Open.pop_back();
			for (const auto& N : Candidates(C)) if (Pieces.count(N) && Held.insert(N).second) Open.push_back(N);
		}
		for (const auto& P : Pieces) if (!Held.count(P.first)) Fallen.push_back(P.first);
		for (const auto& F : Fallen) Pieces.erase(F);
		return Fallen;
	}
	bool Has(const FPieceKey& K) const { return Pieces.count(K) != 0; }
	std::size_t Num() const { return Pieces.size(); }
private:
	std::map<FPieceKey, bool> Pieces;
	using Corner = std::tuple<int32_t, int32_t, int32_t>;
	static std::set<Corner> Corners(const FPieceKey& K)
	{
		const int32_t x = K.X, y = K.Y, z = K.Z;
		switch (K.Type)
		{
		case EPiece::Floor: return {{x,y,z},{x+1,y,z},{x,y+1,z},{x+1,y+1,z}};
		case EPiece::WallX: return {{x,y,z},{x,y+1,z},{x,y,z+1},{x,y+1,z+1}};
		case EPiece::WallY: return {{x,y,z},{x+1,y,z},{x,y,z+1},{x+1,y,z+1}};
		case EPiece::Roof:  return {{x,y,z},{x+1,y,z},{x,y+1,z},{x+1,y+1,z}};
		default:            return {{x,y,z},{x+1,y,z},{x,y+1,z},{x+1,y+1,z},{x,y,z+1},{x+1,y,z+1},{x,y+1,z+1},{x+1,y+1,z+1}};
		}
	}
	/** Connected = sharing a full edge (at least two grid corners). */
	static std::vector<FPieceKey> Candidates(const FPieceKey& K)
	{
		std::vector<FPieceKey> Out; const auto Mine = Corners(K);
		for (int dx = -1; dx <= 1; ++dx) for (int dy = -1; dy <= 1; ++dy) for (int dz = -1; dz <= 1; ++dz) for (int t = 0; t < 5; ++t)
		{
			const FPieceKey N{K.X + dx, K.Y + dy, K.Z + dz, (EPiece)t};
			if (!(N < K) && !(K < N)) continue;
			int Shared = 0; for (const auto& C : Corners(N)) Shared += (int)Mine.count(C);
			if (Shared >= 2) Out.push_back(N);
		}
		return Out;
	}
	bool HasNeighbour(const FPieceKey& K) const { for (const auto& N : Candidates(K)) if (Pieces.count(N)) return true; return false; }
};
}
