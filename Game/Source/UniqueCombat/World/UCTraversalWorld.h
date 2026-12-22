// UNIQUE COMBAT - Phase 05. Water and ladders of the current map.
// AUTHORITY ROLE: built from map data on every machine. The server asks its own copy, never the client.
#pragma once
#include "CoreMinimal.h"
#include "Core/UCInteractable.h"
#include "GameFramework/Actor.h"
#include "Rules/Traversal.h"
#include "Subsystems/WorldSubsystem.h"
#include "UCTraversalWorld.generated.h"
class UStaticMeshComponent; class UInstancedStaticMeshComponent;

/** Bottom at the actor origin, climbing side faces +X, so a climber looks along -X. */
UCLASS()
class UNIQUECOMBAT_API AUCLadder : public AActor
{
	GENERATED_BODY()
public:
	AUCLadder();
	/** Must be the same on server and clients: set it in the map, or spawn it with the same value everywhere. */
	UPROPERTY(EditAnywhere, Category="Ladder") float Length = 600.f;
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
private:
	UPROPERTY(VisibleAnywhere) TObjectPtr<UInstancedStaticMeshComponent> Rungs;
};

UCLASS()
class UNIQUECOMBAT_API UUCTraversalWorld : public UWorldSubsystem
{
	GENERATED_BODY()
public:
	/** Off until a map registers water, so a flat test map at height 0 is not under the sea. */
	bool bHasWater = false;
	UCRules::FWaterMap Water;
	TArray<TWeakObjectPtr<const AUCLadder>> Ladders;
	UCRules::FWaterHit Query(const FVector& At) const { return bHasWater ? Water.Query(At.X, At.Y, At.Z) : UCRules::FWaterHit(); }
	/** How deep this point is below the surface, or a negative number. */
	double DepthAt(const FVector& At) const { const UCRules::FWaterHit H = Query(At); return H.bInside ? H.Surface - At.Z : -1e9; }
	static const UUCTraversalWorld* Get(const UObject* Context) { const UWorld* W = Context ? Context->GetWorld() : nullptr; return W ? W->GetSubsystem<UUCTraversalWorld>() : nullptr; }
};
