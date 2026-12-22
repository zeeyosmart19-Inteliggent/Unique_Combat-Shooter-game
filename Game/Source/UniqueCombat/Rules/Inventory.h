// UNIQUE COMBAT - Phase 09. Engine-free inventory and loot rules.
#pragma once
#include <algorithm>
#include <array>
#include <cstdint>
#include <vector>
namespace UCRules {
enum class ERarity : uint8_t { Common, Uncommon, Rare, Epic, Legendary, Count };
/** ItemId 0 means an empty slot. */
struct FItemStack { int32_t ItemId = 0; int32_t Count = 0; ERarity Rarity = ERarity::Common; int32_t LoadedAmmo = 0; };
class FInventoryRules
{
public:
	static constexpr int32_t NumSlots = 5;
	std::array<FItemStack, NumSlots> Slots{};
	/** Fills matching stacks, then empty slots. Returns the count that did NOT fit (stays on the ground). */
	int32_t Add(FItemStack In, int32_t MaxStack)
	{
		if (In.ItemId <= 0 || In.Count <= 0 || MaxStack <= 0) return std::max(0, In.Count);
		for (auto& S : Slots)
			if (In.Count > 0 && S.ItemId == In.ItemId && S.Rarity == In.Rarity && S.Count < MaxStack)
			{ const int32_t N = std::min(In.Count, MaxStack - S.Count); S.Count += N; In.Count -= N; }
		for (auto& S : Slots)
			if (In.Count > 0 && S.ItemId == 0)
			{ const int32_t N = std::min(In.Count, MaxStack); S = In; S.Count = N; In.Count -= N; }
		return In.Count;
	}
	/** Removes up to Count from a slot and returns what was really removed. */
	FItemStack Remove(int32_t Slot, int32_t Count)
	{
		if (!Valid(Slot) || Count <= 0 || Slots[Slot].ItemId == 0) return {};
		FItemStack Out = Slots[Slot]; Out.Count = std::min(Count, Slots[Slot].Count);
		Slots[Slot].Count -= Out.Count; if (Slots[Slot].Count <= 0) Slots[Slot] = {};
		return Out;
	}
	bool Swap(int32_t A, int32_t B) { if (!Valid(A) || !Valid(B) || A == B) return false; std::swap(Slots[A], Slots[B]); return true; }
	int32_t Total(int32_t Id) const { int32_t N = 0; for (const auto& S : Slots) if (S.ItemId == Id) N += S.Count; return N; }
	static bool Valid(int32_t S) { return S >= 0 && S < NumSlots; }
};
struct FLootEntry { int32_t ItemId = 0; float Weight = 0.f; ERarity Rarity = ERarity::Common; int32_t MinCount = 1, MaxCount = 1; };
/** Roll01 in [0,1). Returns the entry index or -1. Non-positive weights never drop. */
inline int32_t PickWeighted(const std::vector<FLootEntry>& T, double Roll01)
{
	double Sum = 0; for (const auto& E : T) if (E.Weight > 0) Sum += E.Weight;
	if (Sum <= 0) return -1;
	double R = std::clamp(Roll01, 0.0, 0.999999999) * Sum; int32_t Last = -1;
	for (int32_t i = 0; i < (int32_t)T.size(); ++i) if (T[i].Weight > 0) { Last = i; if (R < T[i].Weight) return i; R -= T[i].Weight; }
	return Last;
}
}
