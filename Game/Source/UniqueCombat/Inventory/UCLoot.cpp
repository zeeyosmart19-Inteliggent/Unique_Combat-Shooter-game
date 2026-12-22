#include "Inventory/UCLoot.h"
#include "Core/UCLog.h"
#include "EngineUtils.h"
#include "Inventory/UCPickup.h"
#include "Inventory/UCInventoryComponent.h"

AUCLootSpawnPoint::AUCLootSpawnPoint() { PrimaryActorTick.bCanEverTick = false; bReplicates = false; SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root"))); }
void UUCLootSubsystem::SpawnAll(const UUCLootTable* Table, uint64 Seed, int32 Phase)
{
	UWorld* W = GetWorld();
	if (bDone || !Table || !W || !W->GetAuthGameMode()) return;
	bDone = true;
	std::vector<UCRules::FLootItem> Items;
	for (const FUCLootRow& R : Table->Rows) Items.push_back({R.ItemId, static_cast<UCRules::ELootCat>(FMath::Min<int32>(static_cast<int32>(R.Category), 4)), R.Weight, static_cast<UCRules::ERarity>(FMath::Clamp<int32>(R.MinRarity, 0, 4)), R.MinCount, R.MaxCount});
	std::vector<UCRules::FLootPoint> Points; TArray<const AUCLootSpawnPoint*> Actors; std::map<std::string, UCRules::FLootRegion> Regions; UCRules::FSpawnConfig Cfg;
	for (TActorIterator<AUCLootSpawnPoint> It(W); It; ++It)
	{
		const std::string Poi = TCHAR_TO_UTF8(*It->Poi.ToString());
		Points.push_back({Actors.Num(), Poi, It->Building, It->Category == EUCLootCategory::Any ? UCRules::ELootCat::Count : static_cast<UCRules::ELootCat>(It->Category)}); Actors.Add(*It);
	}
	for (const TPair<FName, float>& D : Table->PoiDensity) Cfg.PoiDensity[TCHAR_TO_UTF8(*D.Key.ToString())] = D.Value;
	for (const TPair<FName, float>& B : Table->PoiRarityBoost) Regions[TCHAR_TO_UTF8(*B.Key.ToString())].RarityBoost = B.Value;
	Cfg.Phase = Phase; Cfg.AmmoItem = Table->AmmoItemForBuildings; Cfg.Caps = {Table->MaxLegendaryPerMatch, Table->MaxEpicPerMatch};
	for (const UCRules::FSpawned& S : UCRules::SpawnLoot(Points, Items, Regions, Cfg, Seed))
	{
		AUCPickup* P = W->SpawnActor<AUCPickup>(Actors[S.Point]->GetActorLocation(), FRotator::ZeroRotator);
		if (!P) continue;
		FUCSlot Slot; Slot.ItemId = S.Stack.ItemId; Slot.Count = S.Stack.Count; Slot.Rarity = static_cast<uint8>(S.Stack.Rarity); P->SetStack(Slot);
		++Spawned; ++ByRarity.FindOrAdd(Slot.Rarity);
	}
	UE_LOG(LogUCInventory, Display, TEXT("Loot: %d spawned from %d points (seed %llu)"), Spawned, Actors.Num(), Seed);
}
void UUCLootSubsystem::LogStats() const
{
	for (const TPair<int32, int32>& R : ByRarity) UE_LOG(LogUCInventory, Display, TEXT("Loot rarity %d: %d"), R.Key, R.Value);
}
