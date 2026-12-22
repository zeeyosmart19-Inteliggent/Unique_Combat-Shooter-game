// UNIQUE COMBAT - Phase 04. C++ parent of ABP_UC_Character. Client presentation only; the graph is described in Docs/phases/04_animation.md.
#pragma once
#include "CoreMinimal.h"
#include "Animation/AnimInstance.h"
#include "Core/UCGameplayEnums.h"
#include "Rules/Anim.h"
#include "UCAnimInstance.generated.h"
class AUCCharacter;
UCLASS()
class UNIQUECOMBAT_API UUCAnimInstance : public UAnimInstance
{
	GENERATED_BODY()
public:
	/** Game thread: copies what is needed from the character. */
	virtual void NativeUpdateAnimation(float Dt) override;
	/** Worker thread: everything else, from the copy only. */
	virtual void NativeThreadSafeUpdateAnimation(float Dt) override;

	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") EUCLocoState State = EUCLocoState::Idle;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float StateTime = 0.f;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float Speed = 0.f;
	/** -180 to 180, + is right. */
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float Direction = 0.f;
	/** 0 forward, then clockwise in 45 degree steps. */
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") int32 DirectionSector = 0;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float Lean = 0.f;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float Slope = 0.f;
	/** Turn the root by this much, then turn the spine back, so feet stay planted. */
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float RootYawOffset = 0.f;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float StrideScale = 1.f;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float PlayRate = 1.f;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") bool bSprinting = false;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") bool bAiming = false;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") bool bFeetPlanted = true;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") EUCWeaponClass WeaponClass = EUCWeaponClass::Unarmed;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float AimPitch = 0.f;
	/** Component-space rotations to add to spine_01, spine_02, spine_03, neck_01 and head. */
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") TArray<FRotator> AimBones;
	/** Left hand goal in component space, and how strongly to use it. */
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") FTransform LeftHandGoal;
	UPROPERTY(Transient, BlueprintReadOnly, Category="UC") float LeftHandAlpha = 0.f;
private:
	struct FCopy { UCRules::FAnimInput In; float Pitch = 0.f; bool bAiming = false, bLeftHand = false; EUCWeaponClass Weapon = EUCWeaponClass::Unarmed; FTransform LeftHand; } Copy;
	UCRules::FAnimTuning Tune;
	UCRules::FAnimPose Pose;
	TWeakObjectPtr<AUCCharacter> Char;
	uint8 Landings = 0, LandingKind = 0;
};
