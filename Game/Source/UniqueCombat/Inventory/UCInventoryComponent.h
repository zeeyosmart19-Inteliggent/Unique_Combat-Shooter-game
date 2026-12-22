// UNIQUE COMBAT - Phase 09. SERVER owns contents; replicated to the owning client only.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Inventory/UCItemRegistry.h"
#include "Rules/Items.h"
#include "Rules/Net.h"
#include "UCInventoryComponent.generated.h"
class AUCPickup;
USTRUCT()
struct FUCSlot
{
	GENERATED_BODY()
	UPROPERTY() int32 ItemId = 0;
	UPROPERTY() int32 Count = 0;
	UPROPERTY() uint8 Rarity = 0;
	UPROPERTY() int32 LoadedAmmo = 0;
};
UCLASS()
class UNIQUECOMBAT_API UUCInventoryComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCInventoryComponent();
	/** Slot -1 is the harvest tool, 0..4 are items. */
	UPROPERTY(Replicated) int32 ActiveSlot = -1;
	UPROPERTY(Replicated) TArray<FUCSlot> Slots;
	UPROPERTY(Replicated) TArray<int32> Ammo;        // index = EUCAmmo
	UPROPERTY(Replicated) TArray<int32> Materials;   // index = UCRules::EMaterial

	/** What everyone can see in this player's hand. The rest of the inventory is private. */
	UPROPERTY(ReplicatedUsing=OnRep_Held) int32 HeldItem = UCItems::HarvestToolId;
	UPROPERTY(ReplicatedUsing=OnRep_Held) uint8 HeldRarity = 0;
	FSimpleMulticastDelegate OnHeldChanged;

	/** SERVER. Returns the count that did not fit. */
	int32 AddItem(const FUCSlot& In);
	/** SERVER. Returns what did not fit under the limit. */
	int32 AddAmmo(EUCAmmo Type, int32 N);
	void AddMaterial(uint8 Type, int32 N);
	bool SpendMaterial(uint8 Type, int32 N);
	void ConsumeOne(int32 Slot);
	void SetLoadedAmmo(int32 Slot, int32 N);
	/** SERVER. Drops everything at the owner's feet (elimination). */
	void DropAll();
	const FUCItemDef* GetActiveItem() const;
	const FUCSlot* GetActiveSlot() const { return Slots.IsValidIndex(ActiveSlot) ? &Slots[ActiveSlot] : nullptr; }

	UFUNCTION(Server, Reliable) void ServerSelect(int32 Slot);
	UCRules::FTokenBucket OpLimit{10, 10};   // select, swap and drop share one bucket: a human cannot do more than about 10 inventory actions a second
	UFUNCTION(Server, Reliable) void ServerSwap(int32 A, int32 B);
	UFUNCTION(Server, Reliable) void ServerDrop(int32 Slot, int32 Count);
	/** Sequenced inventory operation (Move, Swap, Split, Drop, Use). The server answers with LastAckedSeq so the client can roll back its prediction. Rate limited: 20 per second. */
	UFUNCTION(Server, Reliable) void ServerInventoryOp(uint32 Seq, uint8 Op, int32 A, int32 B, int32 Count);
	UPROPERTY(Replicated) uint32 LastAckedSeq = 0;
	/** Server-side notification that the held item changed. */
	FSimpleMulticastDelegate OnActiveChanged;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UFUNCTION() void OnRep_Held();
	void UpdateHeld();
	UCRules::FInvServer OpServer;
	UCRules::FInventoryRules ToRules() const;
	void FromRules(const UCRules::FInventoryRules& R);
	void SpawnDrop(const FUCSlot& S, const FVector& Offset);
};
