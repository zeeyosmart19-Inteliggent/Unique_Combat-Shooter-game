// UNIQUE COMBAT - created by ZEEYO. Phase 04.
// AUTHORITY ROLE: SERVER validates equips (ownership, Phase 19) and replicates compact ids only.
// Clients load/attach meshes locally (cosmetic). Dedicated server never loads meshes. Nothing here changes hitboxes or stats.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Cosmetics/UCCosmeticDefinition.h"
#include "Rules/Appearance.h"
#include "UCCosmeticComponent.generated.h"

class ACharacter;
class USkeletalMeshComponent;
class USkinnedMeshComponent;

/** One byte per choice. Limits and layout: Rules/Appearance.h. */
USTRUCT(BlueprintType)
struct FUCCharacterAppearance
{
	GENERATED_BODY()
	UPROPERTY(EditAnywhere) TArray<uint8> FaceMorphs;   // fixed layout defined in Docs/art/skeleton_spec.md
	UPROPERTY(EditAnywhere) uint8 SkinTone = 128;
	UPROPERTY(EditAnywhere) uint8 EyeColor = 0;
	UPROPERTY(EditAnywhere) uint8 HairStyle = 0;        // 0 = none
	UPROPERTY(EditAnywhere) uint8 HairColor = 0;
	UPROPERTY(EditAnywhere) uint8 FacialHair = 0;       // 0 = none
	UPROPERTY(EditAnywhere) uint8 Scar = 0;
	UPROPERTY(EditAnywhere) uint8 Tattoo = 0;
	UPROPERTY(EditAnywhere) uint8 Body = 0;
	UCRules::FAppearance ToRules() const;
	static FUCCharacterAppearance From(const UCRules::FAppearance& A);
};

UCLASS(ClassGroup=(UC), meta=(BlueprintSpawnableComponent))
class UNIQUECOMBAT_API UUCCosmeticComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCCosmeticComponent();
	/** Base bodies by FUCCharacterAppearance::Body. Section materials must be named Torso, Legs, Feet, Hands and Head. */
	UPROPERTY(EditDefaultsOnly, Category="UC|Cosmetics") TArray<TSoftObjectPtr<USkeletalMesh>> Bodies;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
	virtual void TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn) override;

	/** SERVER: set an equipped item (caller must have validated ownership). */
	void ServerSetEquipped(EUCCosmeticSlot Slot, FPrimaryAssetId Item);
	/** SERVER: out-of-range values are limited, never trusted. */
	void ServerSetAppearance(const FUCCharacterAppearance& A);
	bool HasGlider() const { const int32 i = static_cast<int32>(EUCCosmeticSlot::Glider); return SlotDefs.IsValidIndex(i) && SlotDefs[i]; }
	void SetHeldRarity(uint8 Rarity) { HeldRarity = Rarity; }
	/** Applies a face to any body: the game character or the creator's preview. bMorphs false removes every morph. */
	static void ApplyAppearance(USkinnedMeshComponent* Body, const UCRules::FAppearance& A, bool bMorphs);
	static FName HairAsset(uint8 Style) { return Style ? FName(*FString::Printf(TEXT("Hair_%02d"), Style)) : NAME_None; }
	static FName FacialHairAsset(uint8 Style) { return Style ? FName(*FString::Printf(TEXT("FacialHair_%02d"), Style)) : NAME_None; }

protected:
	UPROPERTY(ReplicatedUsing=OnRep_Equipped) TArray<FName> EquippedIds;   // index = slot, NAME_None = empty
	UPROPERTY(ReplicatedUsing=OnRep_Appearance) FUCCharacterAppearance Appearance;
	UFUNCTION() void OnRep_Equipped();
	UFUNCTION() void OnRep_Appearance();
	void RefreshAll();
	void ApplySlot(int32 SlotIndex);
private:
	/** What a slot shows: the equipped item, or the player's own hair. */
	FName WantedId(int32 SlotIndex) const;
	void Finished(int32 SlotIndex, FName Id);
	/** Hides covered body parts, then colours and cloth. */
	void RefreshParts();
	void RefreshDetail();
	void BuildMerged();
	void DropMerged();
	ACharacter* Char() const;
	UPROPERTY(Transient) TArray<TObjectPtr<USkeletalMeshComponent>> SlotComps;
	UPROPERTY(Transient) TArray<TObjectPtr<const UUCCosmeticDefinition>> SlotDefs;
	UPROPERTY(Transient) TObjectPtr<USkeletalMeshComponent> Merged;
	UPROPERTY(Transient) TObjectPtr<USkinnedMeshComponent> TintedHeld;
	UCRules::EOutfitDetail Detail = UCRules::EOutfitDetail::Full;
	uint8 HeldRarity = 0, TintedRarity = 255;
	bool bTeamTinted = false;
};
