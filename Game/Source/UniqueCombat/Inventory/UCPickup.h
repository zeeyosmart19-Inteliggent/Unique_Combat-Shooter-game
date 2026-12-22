// UNIQUE COMBAT - Phase 09. Ground loot and containers. SERVER spawns and grants.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Core/UCInteractable.h"
#include "Inventory/UCInventoryComponent.h"
#include "UCPickup.generated.h"
class UStaticMeshComponent;
UCLASS()
class UNIQUECOMBAT_API AUCPickup : public AActor, public IUCInteractable
{
	GENERATED_BODY()
public:
	AUCPickup();
	void SetStack(const FUCSlot& In) { Stack = In; }
	virtual void ServerInteract(APawn* User) override;
	virtual FText GetPrompt() const override;
	virtual void BeginPlay() override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
	int32 GetItemId() const { return Stack.ItemId; }
private:
	/** SERVER. Ammunition goes to whoever is near and has room; nobody has to press a key for it. */
	void Attract();
	FTimerHandle MagnetTimer;
	UPROPERTY(Replicated) FUCSlot Stack;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Mesh;
};
UENUM() enum class EUCContainer : uint8 { Crate, Locker, Vending, Safe };
UCLASS()
class UNIQUECOMBAT_API AUCLootContainer : public AActor, public IUCInteractable
{
	GENERATED_BODY()
public:
	AUCLootContainer();
	/** Before FinishSpawning. A locker gives one item, a vending machine healing and ammunition, a safe takes three seconds and gives rare things. */
	UPROPERTY(EditAnywhere, Replicated, Category="Loot") EUCContainer Kind = EUCContainer::Crate;
	static FVector SizeOf(EUCContainer K);
	virtual float GetHoldSeconds() const override { return Kind == EUCContainer::Safe ? 3.f : 0.f; }
	virtual void BeginPlay() override;
	UPROPERTY(EditAnywhere, Category="Loot") int32 Rolls = 2;
	/** Better crates: results below this rarity are raised to it. */
	UPROPERTY(EditAnywhere, Category="Loot") uint8 MinRarity = 0;
	/** SERVER. One roll of the loot table as an item on the floor, with ammunition beside a weapon. */
	static void SpawnRoll(UWorld& World, const FVector& At, uint8 MinRarity = 0);
	virtual void ServerInteract(APawn* User) override;
	virtual FText GetPrompt() const override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UPROPERTY(ReplicatedUsing=OnRep_Opened) bool bOpened = false;
	UFUNCTION() void OnRep_Opened();
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Mesh;
};
