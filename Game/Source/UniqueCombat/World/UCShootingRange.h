// UNIQUE COMBAT - Phase 08. Targets for measuring weapons: standing at fixed distances and one running sideways. Started with uc.range; never in Shipping.
// AUTHORITY ROLE: SERVER only for results. Damage goes through the normal path.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "UCShootingRange.generated.h"
class UStaticMeshComponent;
UCLASS()
class UNIQUECOMBAT_API AUCRangeTarget : public AActor
{
	GENERATED_BODY()
public:
	AUCRangeTarget();
	/** Half the width of its run, 0 = stands still. Before FinishSpawning. */
	UPROPERTY(Replicated) float Run = 0.f;
	UPROPERTY(Replicated) int32 Metres = 0;
	virtual float TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer) override;
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
	/** SERVER. Targets at 10, 25, 50, 100 and 200 metres in front of a place, and a runner at 30. */
	static int32 Build(UWorld& World, const FTransform& From);
private:
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Body;
	UPROPERTY(Replicated) float Left = 200.f;
	/** Seconds from first to last hit of the last elimination, and hits needed. */
	UPROPERTY(Replicated) float LastTime = 0.f;
	UPROPERTY(Replicated) int32 LastHits = 0;
	double First = -1.0, LastHit = -10.0; int32 Hits = 0; FVector Home = FVector::ZeroVector;
};
