#include "Character/UCAnimInstance.h"
#include "Character/UCActionComponent.h"
#include "Character/UCAnimationSet.h"
#include "Character/UCCharacter.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Components/SkeletalMeshComponent.h"
static_assert(static_cast<int>(EUCLocoState::Count) == static_cast<int>(UCRules::ELoco::Count) && static_cast<int>(EUCLocoState::Fall) == static_cast<int>(UCRules::ELoco::Fall), "State lists differ");

void UUCAnimInstance::NativeUpdateAnimation(float Dt)
{
	Super::NativeUpdateAnimation(Dt);
	if (!Char.IsValid())
	{
		Char = Cast<AUCCharacter>(TryGetPawnOwner());
		if (!Char.IsValid()) return;   // editor preview
		Char->OnLandedImpact.AddWeakLambda(this, [this](float, EUCLandingKind Kind) { ++Landings; LandingKind = static_cast<uint8>(Kind); });
	}
	const AUCCharacter& C = *Char;
	const UUCCharacterMovementComponent& M = *C.GetUCMovement();
	using E = UCRules::EAnimMode;
	UCRules::FAnimInput& In = Copy.In;
	In.Mode = M.IsFreefalling() ? E::Parachute : M.IsGliding() ? E::Glide : M.IsMantling() ? E::Mantle : M.IsInWater() ? E::Swim : M.IsOnLadder() ? E::Climb : M.IsFalling() ? E::Air : M.IsSliding() ? E::Slide : C.bIsCrouched ? E::Crouch : E::Ground;
	const FVector V = C.GetActorTransform().InverseTransformVectorNoScale(C.GetVelocity());
	const FVector A = C.GetActorTransform().InverseTransformVectorNoScale(C.GetMoveInput());
	In.VelX = V.X; In.VelY = V.Y; In.VelZ = V.Z; In.AccX = A.X; In.AccY = A.Y;
	In.ActorYaw = C.GetActorRotation().Yaw;
	In.bSprinting = M.IsSprinting();
	const FVector N = M.CurrentFloor.IsWalkableFloor() ? M.CurrentFloor.HitResult.ImpactNormal : FVector::UpVector;
	In.SlopeDeg = FMath::RadiansToDegrees(FMath::Asin(FMath::Clamp(-FVector::DotProduct(N, C.GetActorForwardVector()), -1.0, 1.0)));
	In.LandCount = Landings; In.LandKind = LandingKind;
	Copy.Pitch = FRotator::NormalizeAxis(C.GetBaseAimRotation().Pitch);   // one replicated byte for other players (APawn::RemoteViewPitch)
	Copy.bAiming = C.bIsAiming;
	const UUCActionComponent* Act = C.Actions;
	Copy.Weapon = Act->GetWeaponClass();
	const FUCWeaponAnims* W = Act->Set ? Act->Set->Weapons.Find(Copy.Weapon) : nullptr;
	const USkeletalMeshComponent* Held = Act->GetHeldMesh();
	const EUCAction Doing = Act->GetAction();
	// The left hand leaves the weapon whenever a clip needs it.
	Copy.bLeftHand = W && W->bLeftHandIK && Held && Held->DoesSocketExist(TEXT("hand_l_grip")) && (Doing == EUCAction::None || Doing == EUCAction::HitReact);
	if (Copy.bLeftHand) Copy.LeftHand = Held->GetSocketTransform(TEXT("hand_l_grip")).GetRelativeTransform(GetSkelMeshComponent()->GetComponentTransform());
}

void UUCAnimInstance::NativeThreadSafeUpdateAnimation(float Dt)
{
	Super::NativeThreadSafeUpdateAnimation(Dt);
	UCRules::StepAnim(Tune, Copy.In, Pose, Dt);
	State = static_cast<EUCLocoState>(Pose.State); StateTime = Pose.StateTime;
	Speed = Pose.Speed; Direction = Pose.Direction; DirectionSector = Pose.Sector;
	Lean = Pose.Lean; Slope = Pose.Slope; RootYawOffset = Pose.RootYawOffset;
	StrideScale = Pose.Stride; PlayRate = Pose.PlayRate; bFeetPlanted = Pose.bFeetPlanted;
	bSprinting = Copy.In.bSprinting; bAiming = Copy.bAiming; WeaponClass = Copy.Weapon;
	AimPitch = FMath::FInterpTo(AimPitch, Copy.Pitch, Dt, 20.f);
	const UCRules::FSpineSplit P = UCRules::SplitAim(AimPitch), Y = UCRules::SplitAim(-RootYawOffset);
	AimBones.SetNum(5, EAllowShrinking::No);
	for (int32 i = 0; i < 3; ++i) AimBones[i] = FRotator(P.Spine[i], Y.Spine[i], 0.f);
	AimBones[3] = FRotator(P.Neck, Y.Neck, 0.f); AimBones[4] = FRotator(P.Head, Y.Head, 0.f);
	LeftHandGoal = Copy.LeftHand;
	LeftHandAlpha = FMath::FInterpConstantTo(LeftHandAlpha, Copy.bLeftHand ? 1.f : 0.f, Dt, 8.f);
}
