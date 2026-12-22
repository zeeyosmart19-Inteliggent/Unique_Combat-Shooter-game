// UNIQUE COMBAT - Phase 04. The one asset that connects clips, pose layers and weapon meshes to gameplay. Client only.
#pragma once
#include "CoreMinimal.h"
#include "Animation/AnimNotifies/AnimNotify.h"
#include "Core/UCGameplayEnums.h"
#include "Engine/DataAsset.h"
#include "UCAnimationSet.generated.h"
class UAnimInstance; class UAnimMontage; class USkeletalMesh;

USTRUCT(BlueprintType)
struct FUCMontageList
{
	GENERATED_BODY()
	/** More than one: harvest swings and emotes pick by index, the rest use the first. */
	UPROPERTY(EditAnywhere) TArray<TObjectPtr<UAnimMontage>> Clips;
};
USTRUCT(BlueprintType)
struct FUCWeaponAnims
{
	GENERATED_BODY()
	/** Linked layer class implementing ALI_UC_WeaponPose (idle, aim offset, left hand). */
	UPROPERTY(EditAnywhere) TSubclassOf<UAnimInstance> Layers;
	UPROPERTY(EditAnywhere) TObjectPtr<UAnimMontage> FireHip;
	UPROPERTY(EditAnywhere) TObjectPtr<UAnimMontage> FireAds;
	UPROPERTY(EditAnywhere) TMap<EUCAction, FUCMontageList> Actions;
	/** Two-handed weapons keep the left hand on the mesh socket "hand_l_grip". */
	UPROPERTY(EditAnywhere) bool bLeftHandIK = true;
	/** Where the weapon rests when not in use. */
	UPROPERTY(EditAnywhere) FName HolsterSocket = TEXT("back_weapon");
};
UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCAnimationSet : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	UPROPERTY(EditAnywhere) TMap<EUCWeaponClass, FUCWeaponAnims> Weapons;
	/** Used when a weapon has no clip of its own. */
	UPROPERTY(EditAnywhere) TMap<EUCAction, FUCMontageList> Shared;
	/** Order: front, back, left, right, headshot. Additive. */
	UPROPERTY(EditAnywhere) TArray<TObjectPtr<UAnimMontage>> HitReacts;
	/** Order: front, back, left, right, headshot, fall, storm, explosion. */
	UPROPERTY(EditAnywhere) TArray<TObjectPtr<UAnimMontage>> Deaths;
	/** Item id to the mesh held in the hand. */
	UPROPERTY(EditAnywhere) TMap<int32, TSoftObjectPtr<USkeletalMesh>> HeldMeshes;
	UAnimMontage* Find(EUCWeaponClass Weapon, EUCAction Action, int32 Index) const;
};

/** Put on clips at the frame where something visible happens. Reported to UUCActionComponent::OnCue. */
UCLASS(meta=(DisplayName="UC Cue"))
class UNIQUECOMBAT_API UUCAnimNotify_Cue : public UAnimNotify
{
	GENERATED_BODY()
public:
	UPROPERTY(EditAnywhere, Category="UC") EUCAnimCue Cue = EUCAnimCue::FootLeft;
	virtual void Notify(USkeletalMeshComponent* Mesh, UAnimSequenceBase* Animation, const FAnimNotifyEventReference& Ref) override;
	virtual FString GetNotifyName_Implementation() const override;
};
