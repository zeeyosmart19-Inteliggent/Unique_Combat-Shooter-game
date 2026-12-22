// UNIQUE COMBAT - created by ZEEYO. Phase 03.
// AUTHORITY ROLE: read-only data, identical on client and server (asset ships in both builds).
#pragma once
#include "CoreMinimal.h"
#include "Curves/CurveFloat.h"
#include "Engine/DataAsset.h"
#include "Rules/Movement.h"
#include "UCMovementTuning.generated.h"

/** All movement numbers. Designers edit DA_MovementTuning; nothing here is hard-coded in gameplay code. */
UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCMovementTuning : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	// ---- Ground speeds (cm/s)
	UPROPERTY(EditAnywhere, Category="Speed") float WalkSpeed = 450.f;
	UPROPERTY(EditAnywhere, Category="Speed") float SprintSpeed = 750.f;
	UPROPERTY(EditAnywhere, Category="Speed") float CrouchSpeed = 250.f;
	UPROPERTY(EditAnywhere, Category="Speed") float BackwardMultiplier = 0.75f;
	UPROPERTY(EditAnywhere, Category="Speed") float StrafeMultiplier = 0.9f;
	/** Walking speed while aiming down sights. */
	UPROPERTY(EditAnywhere, Category="Speed") float AimSpeedScale = 0.7f;
	/** Sprint only while input is within this many degrees of facing forward. */
	UPROPERTY(EditAnywhere, Category="Speed", meta=(ClampMin="0", ClampMax="90")) float SprintMaxAngleDeg = 50.f;

	// ---- Responsiveness
	UPROPERTY(EditAnywhere, Category="Feel") float MaxAcceleration = 2400.f;
	UPROPERTY(EditAnywhere, Category="Feel") float BrakingDeceleration = 2200.f;
	UPROPERTY(EditAnywhere, Category="Feel") float GroundFriction = 8.f;
	UPROPERTY(EditAnywhere, Category="Feel") float AirControl = 0.35f;

	/** Degrees per second the body may turn when it is not locked to the camera. */
	UPROPERTY(EditAnywhere, Category="Feel") float RotationRateYaw = 720.f;
	/** Optional curves. X: speed divided by sprint speed. Y: multiplier of the value above. Empty means 1. */
	UPROPERTY(EditAnywhere, Category="Feel") FRuntimeFloatCurve AccelerationBySpeed;
	UPROPERTY(EditAnywhere, Category="Feel") FRuntimeFloatCurve BrakingBySpeed;
	UPROPERTY(EditAnywhere, Category="Feel") FRuntimeFloatCurve FrictionBySpeed;

	// ---- Crouch
	UPROPERTY(EditAnywhere, Category="Crouch") float CrouchedHalfHeight = 60.f;
	/** The collision changes at once (it must be identical on client and server); camera and body blend over this time. */
	UPROPERTY(EditAnywhere, Category="Crouch") float CrouchBlendTime = 0.15f;

	// ---- What stops a sprint
	UPROPERTY(EditAnywhere, Category="Sprint") bool bFiringStopsSprint = true;
	UPROPERTY(EditAnywhere, Category="Sprint") bool bAimingStopsSprint = true;
	UPROPERTY(EditAnywhere, Category="Sprint") bool bReloadingStopsSprint = true;

	// ---- Slide
	UPROPERTY(EditAnywhere, Category="Slide") float SlideEntrySpeedBoost = 1.15f;
	UPROPERTY(EditAnywhere, Category="Slide") float SlideMinSpeed = 600.f;
	UPROPERTY(EditAnywhere, Category="Slide") float SlideExitSpeed = 300.f;
	UPROPERTY(EditAnywhere, Category="Slide") float SlideMaxSpeed = 1000.f;
	UPROPERTY(EditAnywhere, Category="Slide") float SlideFriction = 1.4f;
	UPROPERTY(EditAnywhere, Category="Slide") float SlideSlopeFactor = 1.0f;
	UPROPERTY(EditAnywhere, Category="Slide") float SlideSteering = 250.f;
	UPROPERTY(EditAnywhere, Category="Slide") float SlideMaxDuration = 1.1f;
	UPROPERTY(EditAnywhere, Category="Slide") float SlideCooldown = 0.6f;

	/** Forward speed kept when a jump cancels a slide. Still capped at SlideMaxSpeed. */
	UPROPERTY(EditAnywhere, Category="Slide") float SlideJumpBoost = 1.05f;
	UPROPERTY(EditAnywhere, Category="Slide") float SlideBufferTime = 0.12f;

	// ---- Jump
	UPROPERTY(EditAnywhere, Category="Jump") bool bAllowDoubleJump = false;
	UPROPERTY(EditAnywhere, Category="Jump") float TerminalFallSpeed = 4000.f;
	UPROPERTY(EditAnywhere, Category="Jump") float JumpZVelocity = 700.f;
	UPROPERTY(EditAnywhere, Category="Jump") float CoyoteTime = 0.1f;
	UPROPERTY(EditAnywhere, Category="Jump") float JumpBufferTime = 0.12f;
	UPROPERTY(EditAnywhere, Category="Jump") float JumpMaxHoldTime = 0.18f;

	// ---- Fall damage (impact speed in cm/s)
	UPROPERTY(EditAnywhere, Category="Fall") float FallDamageStartSpeed = 1100.f;
	UPROPERTY(EditAnywhere, Category="Fall") float FallDamageMidSpeed = 2100.f;
	UPROPERTY(EditAnywhere, Category="Fall") float FallDamageMidDamage = 40.f;
	UPROPERTY(EditAnywhere, Category="Fall") float FallDamageLethalSpeed = 3000.f;
	UPROPERTY(EditAnywhere, Category="Fall") float FallDamageLethalAmount = 1000.f;
	/** Impact classes. A full normal jump lands at about 860 and must count as soft. */
	UPROPERTY(EditAnywhere, Category="Fall") float SoftLandMaxSpeed = 900.f;
	UPROPERTY(EditAnywhere, Category="Fall") float HardLandMaxSpeed = 1100.f;

	/** Slower movement for a moment after landing. */
	UPROPERTY(EditAnywhere, Category="Fall") float HardLandRecovery = 0.12f;
	UPROPERTY(EditAnywhere, Category="Fall") float HeavyLandRecovery = 0.4f;
	UPROPERTY(EditAnywhere, Category="Fall") float RecoverySpeedScale = 0.7f;

	/** 0 below start; 0->Mid damage up to MidSpeed; Mid->100 up to LethalSpeed; lethal beyond. Pure function (unit tested). */
	UFUNCTION(BlueprintPure, Category="Fall")
	float ComputeFallDamage(float ImpactSpeed) const;

	// The numbers above in the form the shared rules take.
	UCRules::FGroundTuning Ground() const;
	UCRules::FSlideTuning Slide() const;
	UCRules::FFallTuning Fall() const;
	static float EvalScale(const FRuntimeFloatCurve& Curve, float X);
};

UENUM(BlueprintType)
enum class EUCLandingKind : uint8 { Soft, Hard, Heavy };
