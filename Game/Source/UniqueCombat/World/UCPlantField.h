// UNIQUE COMBAT - Phase 06. Trees, rocks and scrap of the wild land as instances of one actor.
// AUTHORITY ROLE: every machine builds the same field from Rules/Scatter.h. SERVER tracks health and sends which ones are gone.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Rules/Scatter.h"
#include "UCPlantField.generated.h"
class UInstancedStaticMeshComponent;
UCLASS()
class UNIQUECOMBAT_API AUCPlantField : public AActor
{
	GENERATED_BODY()
public:
	AUCPlantField();
	virtual void BeginPlay() override;
	virtual float TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	static constexpr float MaxHp = 100.f;
	UPROPERTY(ReplicatedUsing=OnRep_Gone) TArray<uint16> Gone;
	UFUNCTION() void OnRep_Gone();
	int32 Applied = 0;
	std::vector<UCRules::FPlant> Plants;
	TMap<uint16, float> Hurt;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UInstancedStaticMeshComponent> Kinds[3];
	/** Plant number of every instance, and instance of every plant. */
	TArray<int32> PlantOf[3];
	TArray<int32> InstanceOf;
};
