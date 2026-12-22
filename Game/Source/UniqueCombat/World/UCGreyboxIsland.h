// UNIQUE COMBAT - Phases 06-07. Flat stand-in for Aurelia, built from the same tables as the real map: 14 locations, 158 buildings with rooms,
// stairs and lifts, tunnels, loot, doors, glass, vehicles, a lake, plants and the sky. Grey boxes, not final art.
// AUTHORITY ROLE: every machine builds the same boxes from Rules/Layout.h. SERVER alone spawns doors, loot, lifts and vehicles.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Rules/Layout.h"
#include "UCGreyboxIsland.generated.h"
class UInstancedStaticMeshComponent; class UPointLightComponent;
UCLASS()
class UNIQUECOMBAT_API AUCGreyboxIsland : public AActor
{
	GENERATED_BODY()
public:
	AUCGreyboxIsland();
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
private:
	void BuildGround(const UCRules::FTunnels& Tunnels);
	void BuildBuilding(const UCRules::FBuildingSpot& Spot);
	void BuildUnderground(const UCRules::FTunnels& Tunnels);
	void BuildLandmarks();
	void SpawnVehicles();
	UPointLightComponent* Lamp(const FVector& At, float Strength, float Radius, const FLinearColor& Color);
	UInstancedStaticMeshComponent* Section(const TCHAR* Name);
	/** One component per location, so each is culled as a whole. Last one: ground and tunnels. */
	UPROPERTY(Transient) TArray<TObjectPtr<UInstancedStaticMeshComponent>> Sections;
	UPROPERTY(Replicated) TObjectPtr<class AUCGlassField> Glass;
	UPROPERTY(Transient) TArray<TObjectPtr<UPointLightComponent>> Lamps;
	/** Beside outside doors and on landmarks: on at night only. */
	UPROPERTY(Transient) TArray<TObjectPtr<UPointLightComponent>> NightLamps;
	TArray<FTransform> PaneList;
	bool bPanesDone = false;
public:
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
};
