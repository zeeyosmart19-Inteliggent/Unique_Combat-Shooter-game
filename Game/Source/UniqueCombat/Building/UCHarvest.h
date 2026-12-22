// UNIQUE COMBAT - Phase 11. Harvestable component, row table and the foliage subsystem for big forests.
// AUTHORITY ROLE: SERVER applies hits (Rules/Harvest.h, tested). Clients get the stage (uint8) and play effects from it.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/DataTable.h"
#include "Subsystems/WorldSubsystem.h"
#include "Rules/Harvest.h"
#include "UCHarvest.generated.h"
/** DT_Harvestables row, built from Content-Data/harvest/harvestables.csv. */
USTRUCT(BlueprintType)
struct FUCHarvestRow : public FTableRowBase
{
	GENERATED_BODY()
	UPROPERTY(EditAnywhere) int32 ObjectId = 0;
	UPROPERTY(EditAnywhere) uint8 Material = 0;
	UPROPERTY(EditAnywhere) float MaxHealth = 100.f;
	UPROPERTY(EditAnywhere) int32 TotalYield = 50;
	UPROPERTY(EditAnywhere) int32 Stages = 4;
	UPROPERTY(EditAnywhere) int32 MinToolTier = 0;
	UPROPERTY(EditAnywhere) float WeakSpotRadiusDeg = 12.f;
	UCRules::FHarvestRow ToRules() const { UCRules::FHarvestRow R; R.Id = ObjectId; R.Material = static_cast<UCRules::EMaterial>(FMath::Clamp<int32>(Material, 0, 2)); R.MaxHealth = MaxHealth; R.TotalYield = TotalYield; R.Stages = FMath::Clamp(Stages, 1, 8); R.MinToolTier = MinToolTier; R.WeakSpotRadiusDeg = WeakSpotRadiusDeg; return R; }
};
/** Put on any actor that can be cut: rocks, crates, single trees. The stage is the only replicated value. */
UCLASS(ClassGroup = (UC), meta = (BlueprintSpawnableComponent))
class UNIQUECOMBAT_API UUCHarvestableComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCHarvestableComponent();
	UPROPERTY(EditAnywhere) FDataTableRowHandle Row;
	UPROPERTY(ReplicatedUsing = OnRep_Stage, BlueprintReadOnly) uint8 Stage = 0;
	FSimpleMulticastDelegate OnStageChanged;
	/** SERVER. Returns the yield (0 if rejected). HitAngleDeg is where around the object the swing landed. */
	int32 ServerHit(float ToolDamage, int32 ToolTier, uint64 Seed, double HitAngleDeg, bool& bWeak, bool& bDestroyed);
	virtual void BeginPlay() override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UFUNCTION() void OnRep_Stage() { OnStageChanged.Broadcast(); }
	UCRules::FHarvestRow Rules; UCRules::FHarvestState State; bool bReady = false;
};
/** Instanced foliage cells with stable ids. One damage list and one removed bitset per cell; late joiners get FFoliageCell::Snapshot. */
UCLASS()
class UNIQUECOMBAT_API UUCFoliageHarvestSubsystem : public UWorldSubsystem
{
	GENERATED_BODY()
public:
	/** Level data tells the subsystem how many instances each cell has (baked at cook time from the same list on server and client). */
	void RegisterCell(int32 CellX, int32 CellY, uint32 InstanceCount);
	/** SERVER. Applies a hit to one instance. Yield, destruction and the new stage are returned. */
	bool ServerHit(uint64 FoliageId, const UCRules::FHarvestRow& Row, float ToolDamage, int32 ToolTier, uint64 Seed, double HitAngleDeg, UCRules::FHarvestHit& Out);
	/** SERVER. Once per tick: sends the removals gathered this tick to every client as one message. */
	void FlushRemovals();
	/** CLIENT. Applies a removal batch and hides the instances (hierarchical instanced mesh removal is done by the foliage actor). */
	void ApplyRemovals(const TArray<uint64>& Ids);
	TArray<uint8> SnapshotCell(int32 CellX, int32 CellY) const;
	bool RestoreCell(int32 CellX, int32 CellY, const TArray<uint8>& Bytes);
	UCRules::FEffectBudget Effects;
private:
	TMap<uint64, UCRules::FFoliageCell> Cells;
	TMap<uint64, TMap<uint32, UCRules::FHarvestState>> Live;   // only damaged instances carry full state
	UCRules::FRemovalBuffer Buffer;
	static uint64 CellKey(int32 X, int32 Y) { return UCRules::FoliageId(X, Y, 0); }
};
