// UNIQUE COMBAT - Phases 11-12. Harvestables and player construction. SERVER validates every placement.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "GameFramework/Actor.h"
#include "Subsystems/WorldSubsystem.h"
#include "Rules/Building.h"
#include "Rules/Net.h"
#include "UCBuilding.generated.h"
class UStaticMeshComponent;

UCLASS()
class UNIQUECOMBAT_API AUCHarvestable : public AActor
{
	GENERATED_BODY()
public:
	AUCHarvestable();
	UPROPERTY(EditAnywhere, Category="Harvest") float MaxHp = 100.f;
	UPROPERTY(EditAnywhere, Category="Harvest") int32 TotalYield = 40;
	/** Index of UCRules::EMaterial: 0 timber, 1 stone, 2 alloy. */
	UPROPERTY(EditAnywhere, Replicated, Category="Harvest") uint8 Material = 0;
	virtual float TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	float Hp = -1.f;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Mesh;
};

USTRUCT()
struct FUCPieceKey
{
	GENERATED_BODY()
	UPROPERTY() int32 X = 0;
	UPROPERTY() int32 Y = 0;
	UPROPERTY() int32 Z = 0;
	UPROPERTY() uint8 Type = 0;
	UCRules::FPieceKey ToRules() const { return {X, Y, Z, static_cast<UCRules::EPiece>(Type)}; }
};

UCLASS()
class UNIQUECOMBAT_API AUCBuildingPiece : public AActor
{
	GENERATED_BODY()
public:
	AUCBuildingPiece();
	/** SERVER, before FinishSpawning. */
	void Init(const FUCPieceKey& InKey, uint8 InMaterial, uint8 InRampYaw);
	/** Mesh transform for a piece; shared by the real piece and the placement preview. */
	static FTransform PieceTransform(const FUCPieceKey& K, uint8 RampYaw);
	UPROPERTY(Replicated) FUCPieceKey Key;
	UPROPERTY(Replicated) uint8 Material = 0;
	/** Damage taken so far; current HP = growth curve - DamageTaken. */
	UPROPERTY(Replicated) float DamageTaken = 0.f;
	virtual float TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	double PlacedAt = 0.0;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Mesh;
};

/** SERVER ONLY structure graph. */
UCLASS()
class UNIQUECOMBAT_API UUCStructureSubsystem : public UWorldSubsystem
{
	GENERATED_BODY()
public:
	bool TryPlace(const FUCPieceKey& K, uint8 Material, uint8 RampYaw);
	void DestroyPiece(const FUCPieceKey& K);
private:
	bool TouchesGround(const FUCPieceKey& K) const;
	UCRules::FStructure Graph;
	std::map<UCRules::FPieceKey, TWeakObjectPtr<AUCBuildingPiece>> Actors;
};

UCLASS()
class UNIQUECOMBAT_API UUCBuildComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCBuildComponent();
	/** Local build-mode state. */
	bool bBuildMode = false;
	uint8 PieceKind = 0;   // 0 wall, 1 floor, 2 ramp, 3 roof
	uint8 Material = 0;
	void Toggle() { bBuildMode = !bBuildMode; }
	void SelectPiece(uint8 Kind) { PieceKind = Kind; bBuildMode = true; }
	void CycleMaterial() { Material = (Material + 1) % 3; }
	void Place();
	/** Other players see the build tool in hand. */
	UPROPERTY(Replicated) bool bBuildPose = false;
	UFUNCTION(Server, Reliable) void ServerSetBuildPose(bool bOn);
	UCRules::FTokenBucket PoseLimit{4, 2};
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
	UFUNCTION(Server, Reliable) void ServerPlace(FUCPieceKey Key, uint8 InMaterial, uint8 RampYaw);
	virtual void TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn) override;
private:
	FUCPieceKey ComputeKey(uint8& OutYaw) const;
	UCRules::FTokenBucket Limit{12, 12};
};
