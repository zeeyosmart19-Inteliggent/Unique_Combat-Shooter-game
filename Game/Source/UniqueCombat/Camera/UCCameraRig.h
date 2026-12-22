// UNIQUE COMBAT - created by ZEEYO. Phase 05.
// AUTHORITY ROLE: CLIENT-ONLY presentation. It never changes where a shot goes: shots use the control rotation.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Rules/Camera.h"
#include "UCCameraRig.generated.h"

class UUCSpringArm;
class UCameraComponent;
class UCurveFloat;
class AUCCharacter;

USTRUCT(BlueprintType)
struct FUCCameraPose
{
	GENERATED_BODY()
	UPROPERTY(EditAnywhere) float Arm = 260.f;
	/** X forward, Y toward the chosen shoulder, Z up. */
	UPROPERTY(EditAnywhere) FVector Offset = FVector(0.f, 60.f, 70.f);
	UPROPERTY(EditAnywhere) float FovKick = 0.f;
	/** Time to blend into this pose. Aiming uses the weapon's own time. */
	UPROPERTY(EditAnywhere) float BlendSeconds = 0.25f;
	/** 0 to 1 over the blend. Empty = smooth ease. */
	UPROPERTY(EditAnywhere) TObjectPtr<UCurveFloat> Curve;
};

/** Over-the-shoulder camera: poses, shoulder side, zoom, kicks, shake, recoil and low-health edges. */
UCLASS(ClassGroup=(UC), meta=(BlueprintSpawnableComponent))
class UNIQUECOMBAT_API UUCCameraRig : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCCameraRig();
	/** One entry per UCRules::ECamPose, in that order. */
	UPROPERTY(EditAnywhere, EditFixedSize, Category="Poses") TArray<FUCCameraPose> Poses;
	/** How far the view dips on a soft, hard and heavy landing (cm). */
	UPROPERTY(EditAnywhere, Category="Feel") FVector LandingDip = FVector(3.f, 10.f, 24.f);
	/** Magnification when aiming without a sight. */
	UPROPERTY(EditAnywhere, Category="Aim") float PlainZoom = 1.35f;
	/** Reduce-motion option: no kicks, dips or shake. Follows the saved setting. */
	UPROPERTY(BlueprintReadOnly, Category="Access") bool bReduceMotion = false;

	/** Also saves the side. */
	void SwapShoulder();
	float GetShoulderSign() const { return Shoulder.Shown; }
	/** The weapon in hand. Zoom 1 = no sight, bOverlay = full-screen scope. */
	void SetOptic(float InZoom, float InAdsSeconds, bool bInOverlay) { Zoom = InZoom; AdsSeconds = InAdsSeconds; bOverlay = bInOverlay; }
	/** Added to the arm, for vehicles. */
	float ExtraArm = 0.f;
	/** 0 hip to 1 aimed. */
	float GetAdsAlpha() const { return Ads; }
	/** The scope picture covers the screen. */
	bool IsScoped() const { return bOverlay && Ads > 0.85f; }
	float GetZoom() const { return Zoom; }
	/** Look speed factor for the current zoom, so aiming feels the same through any sight. */
	float GetZoomSensitivity() const;

	void AddTrauma(float Amount) { Shake.Add(Amount); }
	/** Cosmetic recoil in degrees. The camera eases back by itself. */
	void AddRecoil(float Pitch, float Yaw) { RecoilGoal += FVector2D(Pitch, Yaw); }
	/** Every local camera near an explosion. */
	static void ShakeWorld(const UWorld* World, const FVector& At, float Radius, float Strength);

	/** Pure helpers (unit-tested). */
	float ComputeTargetFOV(UCRules::ECamPose Pose, float BaseFov, float AdsAlpha) const;
	virtual void TickComponent(float DeltaTime, ELevelTick Tick, FActorComponentTickFunction* Fn) override;

private:
	void StepShoulder(float Dt);
	UPROPERTY(Transient) TObjectPtr<AUCCharacter> Owner;
	UCRules::FShoulder Shoulder;
	UCRules::FShake Shake;
	UCRules::ECamPose Pose = UCRules::ECamPose::Hip;
	float Side = 1.f, Ads = 0.f, Zoom = 1.f, AdsSeconds = 0.22f, Dip = 0.f, DipGoal = 0.f, LastHealth = -1.f;
	float BlendT = 1.f, FromArm = 260.f, Arm = 260.f, FromKick = 0.f, Kick = 0.f;
	FVector FromOffset = FVector(0, 60, 70), Offset = FVector(0, 60, 70);
	FVector2D RecoilGoal = FVector2D::ZeroVector, Recoil = FVector2D::ZeroVector;
	bool bOverlay = false;
	float ShownExtra = 0.f;
};
