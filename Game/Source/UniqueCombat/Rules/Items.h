// UNIQUE COMBAT - Phase 09. Engine-free item registry, inventory operations, loot generation and pickup arbitration.
// AUTHORITY ROLE: SERVER decides every operation. Clients predict with sequence ids and roll back to the server's state.
#pragma once
#include "Rules/Crypto.h"
#include "Rules/Inventory.h"
#include <algorithm>
#include <cmath>
#include <functional>
#include <map>
#include <optional>
#include <set>
#include <sstream>
#include <string>
#include <vector>
namespace UCRules {
enum class EItemKind : uint8_t { Weapon, Ammo, Heal, Shield, Throwable, Material, Utility, KeyItem, Count };
struct FItemRow { int32_t Id = 0; std::string Name; EItemKind Kind = EItemKind::Utility; int32_t MaxStack = 1; };
enum class ERegistryError : uint8_t { None, BadId, DuplicateId, EmptyName, BadStack, BadKind, TooMany };
/** Items by stable id. The net index is the position in the id-sorted list, so it needs 16 bits whatever the ids are. */
class FItemRegistry
{
public:
	static constexpr size_t MaxItems = 65534;
	ERegistryError Add(const FItemRow& R)
	{
		if (R.Id <= 0) return ERegistryError::BadId;
		if (R.Name.empty()) return ERegistryError::EmptyName;
		if (R.MaxStack < 1 || R.MaxStack > 9999) return ERegistryError::BadStack;
		if ((uint8_t)R.Kind >= (uint8_t)EItemKind::Count) return ERegistryError::BadKind;
		if (Rows.count(R.Id)) return ERegistryError::DuplicateId;
		if (Rows.size() >= MaxItems) return ERegistryError::TooMany;
		Rows[R.Id] = R; Dirty = true; return ERegistryError::None;
	}
	const FItemRow* Find(int32_t Id) const { const auto I = Rows.find(Id); return I == Rows.end() ? nullptr : &I->second; }
	size_t Num() const { return Rows.size(); }
	/** 1-based net index (0 = none). Same list on server and client when the hash matches. */
	uint16_t NetIndex(int32_t Id) const { Build(); const auto I = Index.find(Id); return I == Index.end() ? 0 : I->second; }
	int32_t IdOf(uint16_t Net) const { Build(); return Net >= 1 && Net <= Ordered.size() ? Ordered[Net - 1] : 0; }
	/** Covers id, name, kind and stack of every row in id order. */
	std::string Hash() const { Build(); return Hex(Sha256(Canon)); }
	/** Connect-time check. A client with other data is told to update. */
	bool AcceptsClient(const std::string& ClientHash) const { return SameSecret(Hash(), ClientHash); }
private:
	void Build() const
	{
		if (!Dirty) return;
		Ordered.clear(); Index.clear(); Canon.clear();
		for (const auto& [Id, R] : Rows) { Ordered.push_back(Id); Index[Id] = (uint16_t)Ordered.size(); Canon += std::to_string(Id) + "|" + R.Name + "|" + std::to_string((int)R.Kind) + "|" + std::to_string(R.MaxStack) + "\n"; }
		Dirty = false;
	}
	std::map<int32_t, FItemRow> Rows;
	mutable std::vector<int32_t> Ordered; mutable std::map<int32_t, uint16_t> Index; mutable std::string Canon; mutable bool Dirty = true;
};
inline const char* KindName(EItemKind K) { static const char* N[] = {"Weapon", "Ammo", "Heal", "Shield", "Throwable", "Material", "Utility", "KeyItem"}; return (uint8_t)K < 8 ? N[(uint8_t)K] : "?"; }
inline bool ParseKind(const std::string& S, EItemKind& Out) { for (uint8_t i = 0; i < 8; ++i) if (S == KindName((EItemKind)i)) { Out = (EItemKind)i; return true; } return false; }
/** CSV columns: id,name,kind,max_stack. Returns one message per bad line; good lines are still added. */
inline std::vector<std::string> ImportItemCsv(const std::string& Text, FItemRegistry& Reg)
{
	std::vector<std::string> Errors; std::istringstream In(Text); std::string Line; int N = 0;
	while (std::getline(In, Line))
	{
		++N; if (!Line.empty() && Line.back() == '\r') Line.pop_back();
		if (Line.empty() || Line[0] == '#' || (N == 1 && Line.rfind("id,", 0) == 0)) continue;
		std::vector<std::string> F; std::istringstream L(Line); std::string C; while (std::getline(L, C, ',')) F.push_back(C);
		FItemRow R; EItemKind K;
		if (F.size() != 4 || !ParseKind(F[2], K)) { Errors.push_back("line " + std::to_string(N) + ": expected id,name,kind,max_stack"); continue; }
		try { R.Id = std::stoi(F[0]); R.MaxStack = std::stoi(F[3]); } catch (...) { Errors.push_back("line " + std::to_string(N) + ": number expected"); continue; }
		R.Name = F[1]; R.Kind = K;
		if (const ERegistryError E = Reg.Add(R); E != ERegistryError::None) Errors.push_back("line " + std::to_string(N) + ": rejected (" + std::to_string((int)E) + ")");
	}
	return Errors;
}

// ---- inventory operations -------------------------------------------------------------------
enum class EInvResult : uint8_t { Ok, BadSlot, Empty, NoRoom, BadCount, SameSlot, Stale, RateLimited, NotUsable, Mismatch };
constexpr int32_t MaterialPoolCap = 999;
constexpr int32_t NumAmmoPools = 6, NumMaterialPools = 3;
/** Five hotbar slots plus ammunition and material pools. Pools are separate from the slots and cannot be moved into them. */
struct FInventory
{
	std::array<FItemStack, 5> Slots{};
	std::array<int32_t, NumAmmoPools> Ammo{}; std::array<int32_t, NumMaterialPools> Material{};
	int32_t AmmoCap = 240;
	static bool Valid(int32_t S) { return S >= 0 && S < 5; }
	int32_t Total(int32_t Id) const { int32_t N = 0; for (const auto& S : Slots) if (S.ItemId == Id) N += S.Count; return N; }
	EInvResult Add(FItemStack In, int32_t MaxStack, int32_t& Left)
	{
		Left = In.Count;
		if (In.ItemId <= 0 || In.Count <= 0 || MaxStack <= 0) return EInvResult::BadCount;
		for (auto& S : Slots) if (Left > 0 && S.ItemId == In.ItemId && S.Rarity == In.Rarity && S.Count < MaxStack) { const int32_t N = std::min(Left, MaxStack - S.Count); S.Count += N; Left -= N; }
		for (auto& S : Slots) if (Left > 0 && S.ItemId == 0) { const int32_t N = std::min(Left, MaxStack); S = In; S.Count = N; Left -= N; }
		return Left == In.Count ? EInvResult::NoRoom : EInvResult::Ok;   // partial fit is Ok, with the rest in Left
	}
	/** A full stack on the ground swaps with the selected slot when no room is left. Returns what went to the ground. */
	EInvResult AddOrSwapSelected(FItemStack In, int32_t MaxStack, int32_t Selected, FItemStack& Dropped)
	{
		Dropped = {}; int32_t Left = 0;
		const EInvResult R = Add(In, MaxStack, Left);
		if (R == EInvResult::Ok && Left == 0) return R;
		In.Count = Left;
		if (!Valid(Selected) || Slots[Selected].ItemId == 0) { Dropped = In; return R; }
		Dropped = Slots[Selected]; Slots[Selected] = In; Slots[Selected].Count = std::min(In.Count, MaxStack);
		if (In.Count > MaxStack) Dropped.Count += 0;   // the surplus stays on the ground: caller keeps the source pickup with Count-MaxStack
		return EInvResult::Ok;
	}
	EInvResult Remove(int32_t Slot, int32_t Count, FItemStack& Out)
	{
		Out = {}; if (!Valid(Slot)) return EInvResult::BadSlot; if (Slots[Slot].ItemId == 0) return EInvResult::Empty; if (Count <= 0) return EInvResult::BadCount;
		Out = Slots[Slot]; Out.Count = std::min(Count, Slots[Slot].Count); Slots[Slot].Count -= Out.Count; if (Slots[Slot].Count <= 0) Slots[Slot] = {}; return EInvResult::Ok;
	}
	/** Move merges onto the same kind of stack (up to MaxStack), otherwise swaps. */
	EInvResult Move(int32_t From, int32_t To, int32_t MaxStack)
	{
		if (!Valid(From) || !Valid(To)) return EInvResult::BadSlot; if (From == To) return EInvResult::SameSlot; if (Slots[From].ItemId == 0) return EInvResult::Empty;
		FItemStack &A = Slots[From], &B = Slots[To];
		if (B.ItemId == A.ItemId && B.Rarity == A.Rarity) { const int32_t N = std::min(A.Count, MaxStack - B.Count); B.Count += N; A.Count -= N; if (A.Count <= 0) A = {}; return EInvResult::Ok; }
		std::swap(A, B); return EInvResult::Ok;
	}
	EInvResult Swap(int32_t A, int32_t B) { if (!Valid(A) || !Valid(B)) return EInvResult::BadSlot; if (A == B) return EInvResult::SameSlot; std::swap(Slots[A], Slots[B]); return EInvResult::Ok; }
	/** Takes Count from Slot into an empty slot. */
	EInvResult Split(int32_t Slot, int32_t Count)
	{
		if (!Valid(Slot)) return EInvResult::BadSlot; if (Slots[Slot].ItemId == 0) return EInvResult::Empty; if (Count <= 0 || Count >= Slots[Slot].Count) return EInvResult::BadCount;
		for (auto& S : Slots) if (S.ItemId == 0) { S = Slots[Slot]; S.Count = Count; S.LoadedAmmo = 0; Slots[Slot].Count -= Count; return EInvResult::Ok; }
		return EInvResult::NoRoom;
	}
	/** Uses one of a stack; the effect itself belongs to the health component. */
	EInvResult UseOne(int32_t Slot, bool bConsumable)
	{
		if (!Valid(Slot)) return EInvResult::BadSlot; if (Slots[Slot].ItemId == 0) return EInvResult::Empty; if (!bConsumable) return EInvResult::NotUsable;
		if (--Slots[Slot].Count <= 0) Slots[Slot] = {}; return EInvResult::Ok;
	}
	int32_t AddAmmo(int32_t Pool, int32_t N) { if (Pool < 0 || Pool >= NumAmmoPools || N <= 0) return std::max(0, N); const int32_t Room = std::max(0, AmmoCap - Ammo[Pool]), G = std::min(N, Room); Ammo[Pool] += G; return N - G; }
	int32_t AddMaterial(int32_t Pool, int32_t N) { if (Pool < 0 || Pool >= NumMaterialPools || N <= 0) return std::max(0, N); const int32_t G = std::min(N, MaterialPoolCap - Material[Pool]); Material[Pool] += G; return N - G; }
	bool operator==(const FInventory& O) const { for (int i = 0; i < 5; ++i) if (Slots[i].ItemId != O.Slots[i].ItemId || Slots[i].Count != O.Slots[i].Count || Slots[i].Rarity != O.Slots[i].Rarity) return false; return Ammo == O.Ammo && Material == O.Material; }
};
enum class EInvOp : uint8_t { Move, Swap, Split, Drop, Use };
struct FInvRequest { uint32_t Seq = 0; EInvOp Op = EInvOp::Move; int32_t A = 0, B = 0, Count = 0; };
/** Server side: ordered sequence ids, a request budget per second, and every argument checked by the inventory itself. */
class FInvServer
{
public:
	FInventory Inv; uint32_t LastSeq = 0; int32_t PerSecond = 20;
	std::function<int32_t(int32_t)> StackOf = [](int32_t) { return 60; };
	std::function<bool(int32_t)> Consumable = [](int32_t) { return true; };
	int64_t Dropped = 0;
	EInvResult Handle(const FInvRequest& R, double Now)
	{
		if (Now - WindowStart >= 1.0) { WindowStart = Now; InWindow = 0; }
		if (++InWindow > PerSecond) return EInvResult::RateLimited;
		if (R.Seq <= LastSeq) return EInvResult::Stale;
		LastSeq = R.Seq; return Apply(Inv, R, StackOf, Consumable, &Dropped);
	}
	static EInvResult Apply(FInventory& I, const FInvRequest& R, const std::function<int32_t(int32_t)>& StackOf, const std::function<bool(int32_t)>& Consumable, int64_t* Dropped = nullptr)
	{
		switch (R.Op)
		{
		case EInvOp::Move: return FInventory::Valid(R.A) ? I.Move(R.A, R.B, StackOf(I.Slots[R.A].ItemId)) : EInvResult::BadSlot;
		case EInvOp::Swap: return I.Swap(R.A, R.B);
		case EInvOp::Split: return I.Split(R.A, R.Count);
		case EInvOp::Drop: { FItemStack Out; const EInvResult E = I.Remove(R.A, R.Count, Out); if (E == EInvResult::Ok && Dropped) *Dropped += Out.Count; return E; }
		case EInvOp::Use: return FInventory::Valid(R.A) ? I.UseOne(R.A, Consumable(I.Slots[R.A].ItemId)) : EInvResult::BadSlot;
		}
		return EInvResult::BadCount;
	}
private:
	double WindowStart = 0; int32_t InWindow = 0;
};
/** Client side: applies requests at once (the screen answers immediately), keeps them until acknowledged, and replays the open ones on top of every server state. */
class FInvPredictor
{
public:
	FInventory Shown;
	std::function<int32_t(int32_t)> StackOf = [](int32_t) { return 60; };
	std::function<bool(int32_t)> Consumable = [](int32_t) { return true; };
	FInvRequest Predict(FInvRequest R) { R.Seq = ++NextSeq; FInventory Try = Shown; if (FInvServer::Apply(Try, R, StackOf, Consumable) == EInvResult::Ok) { Shown = Try; Pending.push_back(R); } else { --NextSeq; R.Seq = 0; } return R; }
	/** Server state after request Seq. Rejected requests need no special case: replaying the rest on the truth leaves them out, which is the rollback. */
	int32_t OnServerState(const FInventory& Truth, uint32_t AckedSeq)
	{
		Pending.erase(std::remove_if(Pending.begin(), Pending.end(), [&](const FInvRequest& P) { return P.Seq <= AckedSeq; }), Pending.end());
		FInventory S = Truth; int32_t Dropped = 0;
		std::vector<FInvRequest> Keep; for (const FInvRequest& P : Pending) { if (FInvServer::Apply(S, P, StackOf, Consumable) == EInvResult::Ok) Keep.push_back(P); else ++Dropped; }
		Pending = Keep; Shown = S; return Dropped;
	}
	size_t NumPending() const { return Pending.size(); }
private:
	uint32_t NextSeq = 0; std::vector<FInvRequest> Pending;
};
/** Inventories of players who dropped out stay for 120 s. */
class FReconnectStore
{
public:
	static constexpr double Seconds = 120.0;
	void Put(const std::string& Player, const FInventory& I, double Now) { Held[Player] = {I, Now}; }
	std::optional<FInventory> Take(const std::string& Player, double Now) { const auto It = Held.find(Player); if (It == Held.end()) return std::nullopt; const bool Fresh = Now - It->second.second <= Seconds; auto Out = It->second.first; Held.erase(It); return Fresh ? std::optional<FInventory>(Out) : std::nullopt; }
	size_t Expire(double Now) { size_t N = 0; for (auto It = Held.begin(); It != Held.end();) if (Now - It->second.second > Seconds) { It = Held.erase(It); ++N; } else ++It; return N; }
private:
	std::map<std::string, std::pair<FInventory, double>> Held;
};

// ---- world pickups ----------------------------------------------------------------------------
enum class EPickupResult : uint8_t { Taken, TooFar, NoLineOfSight, Locked, Gone, NoRoom, RateLimited };
struct FPickupState { int32_t Id = 0; bool bGone = false; int32_t Owner = -1; double LockUntil = 0; };
/** First valid request wins; the item is locked to that player for 0.5 s while the grant is applied. */
inline EPickupResult TryPickup(FPickupState& P, int32_t Player, double DistanceCm, bool bLineOfSight, bool bRoom, double Now, double ReachCm = 300)
{
	if (P.bGone) return EPickupResult::Gone;
	if (!(DistanceCm >= 0 && DistanceCm <= ReachCm)) return EPickupResult::TooFar;
	if (!bLineOfSight) return EPickupResult::NoLineOfSight;
	if (P.Owner >= 0 && P.Owner != Player && Now < P.LockUntil) return EPickupResult::Locked;
	if (!bRoom) return EPickupResult::NoRoom;
	P.Owner = Player; P.LockUntil = Now + 0.5; P.bGone = true; return EPickupResult::Taken;
}
/** Where a dropped item lands: a short arc away from the player, never below the kill volume. Returns false if it must go back to a safe point. */
inline bool DropLanding(double X, double Y, double Z, double Yaw, double GroundZ, double KillZ, double& OutX, double& OutY, double& OutZ)
{
	OutX = X + std::cos(Yaw) * 180; OutY = Y + std::sin(Yaw) * 180; OutZ = std::max(GroundZ, Z - 100);
	if (OutZ < KillZ) { OutX = X; OutY = Y; OutZ = std::max(GroundZ, KillZ + 200); return false; }
	return true;
}

// ---- loot ---------------------------------------------------------------------------------------
enum class ELootCat : uint8_t { Weapon, Ammo, Heal, Utility, Throwable, Count };
struct FLootItem { int32_t ItemId = 0; ELootCat Cat = ELootCat::Weapon; float Weight = 1; ERarity MinRarity = ERarity::Common; int32_t MinCount = 1, MaxCount = 1; };
struct FLootRegion { std::string Name; std::array<float, 5> CatWeight{{3, 4, 2, 1, 1}}; float RarityBoost = 0; };   // boost shifts rarity weights toward higher tiers
/** Rarity weights by circle phase (0 = first). Later phases favour higher rarity; the first rarity never reaches zero. */
inline std::array<double, 5> RarityWeights(int32_t Phase, float RegionBoost = 0)
{
	std::array<double, 5> W{{60, 25, 10, 4, 1}}; const double Shift = std::clamp(Phase, 0, 7) * 0.12 + RegionBoost;
	for (int i = 1; i < 5; ++i) W[i] *= std::pow(1.0 + Shift, i);
	return W;
}
struct FGlobalCaps { int32_t Legendary = 6, Epic = 30; };
struct FLootCounters { int32_t Legendary = 0, Epic = 0; };
struct FLootRoll { FItemStack Stack; ELootCat Cat = ELootCat::Weapon; };
/** One roll. A capped rarity falls back to the next lower rarity, so caps never leave a spawn empty. */
inline FLootRoll RollLoot(const std::vector<FLootItem>& Items, const FLootRegion& Region, int32_t Phase, FSeedRng& Rng, FLootCounters& Seen, const FGlobalCaps& Caps, int32_t ForceCat = -1, int32_t MinRarity = 0)
{
	FLootRoll Out; double CatSum = 0; for (int c = 0; c < 5; ++c) CatSum += Region.CatWeight[c];
	int32_t Cat = ForceCat;
	if (Cat < 0) { double R = Rng.Unit() * CatSum; Cat = 4; for (int c = 0; c < 5; ++c) { if (R < Region.CatWeight[c]) { Cat = c; break; } R -= Region.CatWeight[c]; } }
	auto RW = RarityWeights(Phase, Region.RarityBoost); double RSum = 0; for (int i = std::max(0, MinRarity); i < 5; ++i) RSum += RW[i];
	double R = Rng.Unit() * RSum; int32_t Rar = 4; for (int i = std::max(0, MinRarity); i < 5; ++i) { if (R < RW[i]) { Rar = i; break; } R -= RW[i]; }
	if (Rar == 4 && Seen.Legendary >= Caps.Legendary) Rar = 3;
	if (Rar == 3 && Seen.Epic >= Caps.Epic) Rar = 2;
	std::vector<const FLootItem*> Pool;
	for (; Pool.empty() && Rar >= 0; --Rar) for (const FLootItem& I : Items) if ((int32_t)I.Cat == Cat && I.Weight > 0 && (int32_t)I.MinRarity <= Rar) Pool.push_back(&I);
	if (Pool.empty()) return Out;
	++Rar;   // the loop stepped one past the tier that produced a pool
	double WS = 0; for (auto* I : Pool) WS += I->Weight; double P = Rng.Unit() * WS; const FLootItem* Pick = Pool.back();
	for (auto* I : Pool) { if (P < I->Weight) { Pick = I; break; } P -= I->Weight; }
	Out.Cat = Pick->Cat; Out.Stack.ItemId = Pick->ItemId; Out.Stack.Count = Rng.Range(Pick->MinCount, Pick->MaxCount);
	const bool bGear = Pick->Cat == ELootCat::Weapon; Out.Stack.Rarity = bGear ? (ERarity)std::clamp(std::max(Rar, (int32_t)Pick->MinRarity), 0, 4) : ERarity::Common;
	if (Out.Stack.Rarity == ERarity::Legendary) ++Seen.Legendary; else if (Out.Stack.Rarity == ERarity::Epic) ++Seen.Epic;
	return Out;
}
struct FLootPoint { int32_t Id = 0; std::string Poi; int32_t Building = -1; ELootCat Cat = ELootCat::Weapon; };   // Cat: what the placed spawn point is meant for
struct FSpawned { int32_t Point = 0; FItemStack Stack; };
struct FSpawnConfig { std::map<std::string, float> PoiDensity; float DefaultDensity = 0.7f; int32_t Phase = 0; FGlobalCaps Caps; int32_t AmmoItem = 0; ELootCat AmmoFor = ELootCat::Ammo; };
/** The whole match's ground loot, once, at the start. No respawn. Every building gets at least one ammunition spawn. */
inline std::vector<FSpawned> SpawnLoot(const std::vector<FLootPoint>& Points, const std::vector<FLootItem>& Items, const std::map<std::string, FLootRegion>& Regions, const FSpawnConfig& Cfg, uint64_t Seed, FLootCounters* OutSeen = nullptr)
{
	FSeedRng Rng(Seed); FLootCounters Seen; std::vector<FSpawned> Out; std::set<int32_t> Buildings, HasAmmo; const FLootRegion Fallback;
	for (const FLootPoint& P : Points)
	{
		if (P.Building >= 0) Buildings.insert(P.Building);
		const auto D = Cfg.PoiDensity.find(P.Poi); const double Density = D == Cfg.PoiDensity.end() ? Cfg.DefaultDensity : D->second;
		const auto Rg = Regions.find(P.Poi); const FLootRegion& Region = Rg == Regions.end() ? Fallback : Rg->second;
		const bool bGuarantee = P.Building >= 0 && P.Cat == ELootCat::Ammo && !HasAmmo.count(P.Building);
		if (!bGuarantee && Rng.Unit() > Density) continue;
		const FLootRoll R = RollLoot(Items, Region, Cfg.Phase, Rng, Seen, Cfg.Caps, P.Cat == ELootCat::Count ? -1 : (int32_t)P.Cat);
		if (R.Stack.ItemId == 0) continue;
		if (R.Cat == ELootCat::Ammo && P.Building >= 0) HasAmmo.insert(P.Building);
		Out.push_back({P.Id, R.Stack});
	}
	for (const int32_t B : Buildings) if (!HasAmmo.count(B) && Cfg.AmmoItem)
	{   // the guarantee for buildings that had no ammo point at all: add to the first point of that building
		for (const FLootPoint& P : Points) if (P.Building == B) { Out.push_back({P.Id, {Cfg.AmmoItem, 30, ERarity::Common, 0}}); break; }
	}
	if (OutSeen) *OutSeen = Seen;
	return Out;
}
/** Hold-to-open chests: every Nth open without a Rare or better gives one. Counter lives on the server per player. */
struct FPity { int32_t Misses = 0; int32_t Limit = 4;
	int32_t MinRarityForNext() const { return Misses + 1 >= Limit ? (int32_t)ERarity::Rare : 0; }
	void Report(ERarity Got) { if (Got >= ERarity::Rare) Misses = 0; else ++Misses; } };
}
