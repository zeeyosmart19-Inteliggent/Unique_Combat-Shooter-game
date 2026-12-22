#include "Camera/UCCameraRig.h"
#include "Camera/CameraComponent.h"
#include "Camera/UCSpringArm.h"
#include "Character/UCCharacter.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Combat/UCHealthComponent.h"
#include "Core/UCMaterialParams.h"
#include "Core/UCSettings.h"
#include "Curves/CurveFloat.h"
#include "Engine/World.h"
#include "EngineUtils.h"

UUCCameraRig::UUCCameraRig()
{
	PrimaryComponentTick.bCanEverTick = true;
	PrimaryComponentTick.TickGroup = TG_PostUpdateWork;   // after movement so the camera never trails a frame behind
	const auto Add = [this](float InArm, FVector InOffset, float InKick, float Seconds) { FUCCameraPose P; P.Arm = InArm; P.Offset = InOffset; P.FovKick = InKick; P.BlendSeconds = Seconds; Poses.Add(P); };
	Add(260.f, {0, 60, 70}, 0.f, .25f);    // hip
	Add(150.f, {0, 50, 60}, 0.f, .22f);    // aiming; the weapon sets the time
	Add(240.f, {0, 58, 40}, 0.f, .18f);    // crouch
	Add(290.f, {0, 55, 66}, 4.f, .30f);    // sprint
	Add(270.f, {0, 55, 25}, 7.f, .15f);    // slide
	Add(320.f, {0, 40, 60}, 0.f, .40f);    // swim
	Add(620.f, {0, 0, 120}, 12.f, .60f);   // freefall: pulls back
	Add(760.f, {0, 0, 160}, 4.f, .80f);    // glide
}
void UUCCameraRig::SwapShoulder()
{
	Shoulder.Choose(-Shoulder.Preferred);
	if (UUCSettings* S = UUCSettings::GetMutable()) { S->bLeftShoulder = Shoulder.Preferred < 0; S->SaveConfig(); }
}
float UUCCameraRig::ComputeTargetFOV(UCRules::ECamPose P, float BaseFov, float AdsAlpha) const
{
	const float Base = UCRules::ClampFov(BaseFov) + (bReduceMotion ? 0.f : Poses[static_cast<int32>(P)].FovKick);
	const float Aimed = UCRules::ScopeFov(UCRules::ClampFov(BaseFov), FMath::Max(Zoom, PlainZoom));
	return FMath::Lerp(Base, Aimed, static_cast<float>(UCRules::SmoothStep01(AdsAlpha)));
}
float UUCCameraRig::GetZoomSensitivity() const
{
	const float Base = UCRules::ClampFov(UUCSettings::Get()->FieldOfView);
	return Owner && Owner->FollowCamera ? UCRules::ZoomSensitivity(Base, FMath::Min(Owner->FollowCamera->FieldOfView, Base)) : 1.f;
}
void UUCCameraRig::ShakeWorld(const UWorld* World, const FVector& At, float Radius, float Strength)
{
	if (!World || World->GetNetMode() == NM_DedicatedServer) return;
	for (TActorIterator<AUCCharacter> It(World); It; ++It) if (It->IsLocallyControlled() && It->CameraRig) It->CameraRig->AddTrauma(UCRules::ExplosionTrauma(FVector::Dist(At, It->GetActorLocation()), Radius, Strength));
}
void UUCCameraRig::StepShoulder(float Dt)
{
	// Room on each side of the head, 0 to 1. Only the sideways part: the arm itself is the spring arm's job.
	const FVector Head = Owner->GetActorLocation() + FVector(0, 0, 60), Right = FRotationMatrix(FRotator(0, Owner->GetControlRotation().Yaw, 0)).GetUnitAxis(EAxis::Y);
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCShoulder), false, Owner);
	const auto Room = [&](float Way) { FHitResult H; return GetWorld()->SweepSingleByChannel(H, Head, Head + Right * Way * 95.f, FQuat::Identity, ECC_Camera, FCollisionShape::MakeSphere(12.f), Q) ? H.Time : 1.f; };
	Side = FMath::FInterpTo(Side, Shoulder.Step(Room(Shoulder.Preferred), Room(-Shoulder.Preferred), Dt), Dt, 10.f);
}
void UUCCameraRig::TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn)
{
	Super::TickComponent(Dt, Tick, Fn);
	const UUCSettings* Options = UUCSettings::Get();
	if (!Owner)
	{
		Owner = Cast<AUCCharacter>(GetOwner());
		if (!Owner) return;
		Owner->OnLandedImpact.AddWeakLambda(this, [this](float, EUCLandingKind Kind) { DipGoal = bReduceMotion ? 0.f : LandingDip[static_cast<int32>(Kind)]; });
		Shoulder.Choose(Options->bLeftShoulder ? -1.f : 1.f); Side = Shoulder.Shown;
	}
	Ads = UCRules::StepAds(Ads, Owner->bIsAiming, AdsSeconds, Dt);   // every machine: the server's spread uses it too
	UUCSpringArm* SA = Owner->SpringArm;
	if (!Owner->IsLocallyControlled() || !SA || !Owner->FollowCamera) return;   // remote players: no camera work

	bReduceMotion = Options->bReduceMotion;
	const UUCCharacterMovementComponent& M = *Owner->GetUCMovement();
	const UCRules::ECamPose Want = UCRules::PickPose({Owner->bIsAiming, Owner->bIsCrouched, M.IsSprinting(), M.IsSliding(), M.IsInWater(), M.IsFreefalling(), M.IsGliding()});
	if (Want != Pose) { Pose = Want; BlendT = 0.f; FromArm = Arm; FromOffset = Offset; FromKick = Kick; }
	const FUCCameraPose& P = Poses[static_cast<int32>(Pose)];
	BlendT = FMath::Min(1.f, BlendT + Dt / FMath::Max(0.05f, Pose == UCRules::ECamPose::Ads ? AdsSeconds : P.BlendSeconds));
	const float A = P.Curve ? P.Curve->GetFloatValue(BlendT) : UCRules::SmoothStep01(BlendT);
	Arm = FMath::Lerp(FromArm, IsScoped() ? 0.f : P.Arm, A); Offset = FMath::Lerp(FromOffset, P.Offset, A); Kick = FMath::Lerp(FromKick, P.FovKick, A);

	StepShoulder(Dt);
	Dip = FMath::FInterpTo(Dip, DipGoal, Dt, 18.f);
	DipGoal = FMath::FInterpTo(DipGoal, 0.f, Dt, 9.f);   // down fast, back up softly
	ShownExtra = FMath::FInterpTo(ShownExtra, ExtraArm * (1.f - Ads), Dt, 4.f);
	SA->TargetArmLength = Arm + ShownExtra;
	SA->SocketOffset = FVector(Offset.X, IsScoped() ? 0.f : Offset.Y * Side, Offset.Z - Dip);

	const float Base = UCRules::ClampFov(Options->FieldOfView);
	const float Aimed = UCRules::ScopeFov(Base, FMath::Max(Zoom, PlainZoom));
	Owner->FollowCamera->SetFieldOfView(FMath::Lerp(Base + (bReduceMotion ? 0.f : Kick), Aimed, static_cast<float>(UCRules::SmoothStep01(Ads))));
	Owner->GetMesh()->SetOwnerNoSee(IsScoped());

	// Damage shake, then everything that only turns the picture. The shot direction is not touched.
	const UUCHealthComponent* H = Owner->FindComponentByClass<UUCHealthComponent>();
	const float Health = H ? H->Health + H->Shield : 100.f;
	if (LastHealth >= 0.f && Health < LastHealth) AddTrauma(UCRules::DamageTrauma(LastHealth - Health));
	LastHealth = Health;
	const UCRules::FVec3 S = Shake.Step(Dt, bReduceMotion ? 0.f : Options->CameraShake);
	RecoilGoal = FMath::Vector2DInterpTo(RecoilGoal, FVector2D::ZeroVector, Dt, 7.f);
	Recoil = FMath::Vector2DInterpTo(Recoil, RecoilGoal, Dt, 28.f);
	const float R = bReduceMotion ? 0.35f : 1.f;
	Owner->FollowCamera->SetRelativeRotation(FRotator(S.X + Recoil.X * R, S.Y + Recoil.Y * R, S.Z));
	const float Edge = H ? UCRules::LowHealthVignette(H->Health, bReduceMotion ? 0.0 : GetWorld()->GetTimeSeconds()) : 0.f;
	FPostProcessSettings& PP = Owner->FollowCamera->PostProcessSettings;
	PP.bOverride_VignetteIntensity = Edge > 0.f; PP.VignetteIntensity = 0.4f + Edge * 1.4f;
	// Foliage between camera and character fades in its material (Docs/art/materials.md, "View tunnel").
	UCMaterialParams::SetVector(GetWorld(), TEXT("ViewTunnelStart"), Owner->FollowCamera->GetComponentLocation());
	UCMaterialParams::SetVector(GetWorld(), TEXT("ViewTunnelEnd"), Owner->GetActorLocation() + FVector(0, 0, 40));
}
