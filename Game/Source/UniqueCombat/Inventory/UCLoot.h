// UNIQUE COMBAT - Phase 09. Ground loot: spawn points placed in the level and a subsystem that fills them once per match.
// AUTHORITY ROLE: SERVER only. Clients see the pickups as ordinary replicated actors.
#pragma once
#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "GameFramework/Actor.h"
#include "Subsystems/WorldSubsystem.h"
#include "Rules/Items.h"
#include "UCLoot.generated.h"
UENUM() enum class EUCLootCategory : uint8 { Weapon, Ammo, Heal, Utility, Throwable, Any };
USTRUCT()
struct FUCLootRow
{
	GENERATED_BODY()
	UPROPERTY(EditAnywhere) int32 ItemId = 0;
	UPROPERTY(EditAnywhere) EUCLootCategory Category = EUCLootCategory::Weapon;
	UPROPERTY(EditAnywhere) float Weight = 1.f;
	UPROPERTY(EditAnywhere) uint8 MinRarity = 0;
	UPROPERTY(EditAnywhere) int32 MinCount = 1;
	UPROPERTY(EditAnywhere) int32 MaxCount = 1;
};
/** Weighted rows plus density per point of interest. Asset /Game/UC/Items/DA_LootTable. */
UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCLootTable : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	UPROPERTY(EditAnywhere) TArray<FUCLootRow> Rows;
	UPROPERTY(EditAnywhere) TMap<FName, float> PoiDensity;
	UPROPERTY(EditAnywhere) TMap<FName, float> PoiRarityBoost;
	UPROPERTY(EditAnywhere) int32 AmmoItemForBuildings = 61;
	UPROPERTY(EditAnywhere) int32 MaxLegendaryPerMatch = 6;
	UPROPERTY(EditAnywhere) int32 MaxEpicPerMatch = 30;
};
/** Place in the level. Poi names a point of interest from Content-Data/world; Building groups points inside one building. */
UCLASS()
class UNIQUECOMBAT_API AUCLootSpawnPoint : public AActor
{
	GENERATED_BODY()
public:
	AUCLootSpawnPoint();
	UPROPERTY(EditAnywhere) FName Poi;
	UPROPERTY(EditAnywhere) int32 Building = -1;
	UPROPERTY(EditAnywhere) EUCLootCategory Category = EUCLootCategory::Any;
};
UCLASS()
class UNIQUECOMBAT_API UUCLootSubsystem : public UWorldSubsystem
{
	GENERATED_BODY()
public:
	/** SERVER. Fills every spawn point once with the match seed. Calling it twice does nothing: loot never respawns. */
	void SpawnAll(const UUCLootTable* Table, uint64 Seed, int32 Phase = 0);
	/** SERVER, dev builds. Logs counts by item and rarity; uc.loot.stats. */
	void LogStats() const;
	int32 NumSpawned() const { return Spawned; }
private:
	bool bDone = false; int32 Spawned = 0;
	TMap<int32, int32> ByRarity;
};
