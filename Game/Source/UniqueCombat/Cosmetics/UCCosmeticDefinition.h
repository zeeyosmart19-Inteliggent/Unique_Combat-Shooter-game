// UNIQUE COMBAT - created by ZEEYO. Phase 04. Data only (client+server identical).
#pragma once
#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "UCCosmeticDefinition.generated.h"

class USkeletalMesh;
class UMaterialInterface;

UENUM(BlueprintType)
enum class EUCCosmeticSlot : uint8 { Head, Hair, Torso, Legs, Feet, Hands, Back, Face, Glider, Tool, Count UMETA(Hidden) };

UENUM(BlueprintType, meta=(Bitflags, UseEnumValuesAsMaskValuesInEditor="true"))
enum class EUCBodyRegion : uint8 { None=0, Torso=1<<0, Legs=1<<1, Feet=1<<2, Hands=1<<3, Hair=1<<4, Head=1<<5 };
ENUM_CLASS_FLAGS(EUCBodyRegion);

UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCCosmeticDefinition : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	virtual FPrimaryAssetId GetPrimaryAssetId() const override { return FPrimaryAssetId("Cosmetic", GetFName()); }

	UPROPERTY(EditAnywhere) EUCCosmeticSlot Slot = EUCCosmeticSlot::Torso;
	UPROPERTY(EditAnywhere) FText DisplayName;
	UPROPERTY(EditAnywhere) TSoftObjectPtr<USkeletalMesh> Mesh;
	UPROPERTY(EditAnywhere) TArray<TSoftObjectPtr<UMaterialInterface>> MaterialOverrides;
	/** Body regions this item hides to prevent clipping (bitmask of EUCBodyRegion). */
	UPROPERTY(EditAnywhere, meta=(Bitmask, BitmaskEnum="/Script/UniqueCombat.EUCBodyRegion")) int32 HiddenRegions = 0;
	/** Must stay true: cosmetics never change hitboxes or stats. */
	UPROPERTY(VisibleAnywhere) bool bGameplayNeutral = true;
};
