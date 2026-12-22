#include "Character/UCCharacterMovementComponent.h"
#include "Character/UCMovementTuning.h"
#include "Character/UCCharacter.h"
#include "Character/UCTraversalTuning.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "Components/CapsuleComponent.h"
#include "Core/UCLog.h"
#include "World/UCTraversalWorld.h"

// ===================== Saved move =====================
void FSavedMove_UC::Clear()
{
	Super::Clear();
	bSavedWantsToSprint = 0;
	bSavedWantsToSlide = 0;
	bSavedWantsToDeploy = 0;
	bSavedWantsToAim = 0;
}

uint8 FSavedMove_UC::GetCompressedFlags() const
{
	uint8 Result = Super::GetCompressedFlags();
	if (bSavedWantsToSprint) Result |= FLAG_Custom_0;
	if (bSavedWantsToSlide)  Result |= FLAG_Custom_1;
	if (bSavedWantsToDeploy) Result |= FLAG_Custom_2;
	if (bSavedWantsToAim) Result |= FLAG_Custom_3;
	return Result;
}

bool FSavedMove_UC::CanCombineWith(const FSavedMovePtr& NewMove, ACharacter* InCharacter, float MaxDelta) const
{
	const FSavedMove_UC* Other = static_cast<const FSavedMove_UC*>(NewMove.Get());
	if (bSavedWantsToSprint != Other->bSavedWantsToSprint || bSavedWantsToSlide != Other->bSavedWantsToSlide || bSavedWantsToDeploy != Other->bSavedWantsToDeploy || bSavedWantsToAim != Other->bSavedWantsToAim)
		return false;
	return Super::CanCombineWith(NewMove, InCharacter, MaxDelta);
}

void FSavedMove_UC::SetMoveFor(ACharacter* C, float InDeltaTime, FVector const& NewAccel, FNetworkPredictionData_Client_Character& ClientData)
{
	Super::SetMoveFor(C, InDeltaTime, NewAccel, ClientData);
	if (const UUCCharacterMovementComponent* M = Cast<UUCCharacterMovementComponent>(C->GetCharacterMovement()))
	{
		bSavedWantsToSprint = M->bWantsToSprint;
		bSavedWantsToSlide = M->bWantsToSlide;
		bSavedWantsToDeploy = M->bWantsToDeploy;
		bSavedWantsToAim = M->bWantsToAim;
	}
}

void FSavedMove_UC::PrepMoveFor(ACharacter* C)
{
	Super::PrepMoveFor(C);
	if (UUCCharacterMovementComponent* M = Cast<UUCCharacterMovementComponent>(C->GetCharacterMovement()))
	{
		M->bWantsToSprint = bSavedWantsToSprint;
		M->bWantsToSlide = bSavedWantsToSlide;
		M->bWantsToDeploy = bSavedWantsToDeploy;
		M->bWantsToAim = bSavedWantsToAim;
	}
}

FSavedMovePtr FNetworkPredictionData_Client_UC::AllocateNewMove()
{
	return FSavedMovePtr(new FSavedMove_UC());
}

// ===================== Component =====================
UUCCharacterMovementComponent::UUCCharacterMovementComponent()
{
	NavAgentProps.bCanCrouch = true;
	SetIsReplicatedByDefault(true);
	SetMoveResponseDataContainer(MoveResponse);
}

void UUCCharacterMovementComponent::SetTuning(const UUCMovementTuning* InTuning)
{
	Tuning = InTuning;
	if (!Tuning) return;
	MaxWalkSpeed = Tuning->WalkSpeed;
	MaxWalkSpeedCrouched = Tuning->CrouchSpeed;
	MaxAcceleration = Tuning->MaxAcceleration;
	BrakingDecelerationWalking = Tuning->BrakingDeceleration;
	GroundFriction = Tuning->GroundFriction;
	AirControl = Tuning->AirControl;
	JumpZVelocity = Tuning->JumpZVelocity;
	RotationRate = FRotator(0.f, Tuning->RotationRateYaw, 0.f);
	SetCrouchedHalfHeight(Tuning->CrouchedHalfHeight);
}

FNetworkPredictionData_Client* UUCCharacterMovementComponent::GetPredictionData_Client() const
{
	check(PawnOwner != nullptr);
	if (ClientPredictionData == nullptr)
	{
		UUCCharacterMovementComponent* Mutable = const_cast<UUCCharacterMovementComponent*>(this);
		Mutable->ClientPredictionData = new FNetworkPredictionData_Client_UC(*this);
	}
	return ClientPredictionData;
}

void UUCCharacterMovementComponent::UpdateFromCompressedFlags(uint8 Flags)
{
	Super::UpdateFromCompressedFlags(Flags);
	bWantsToSprint = (Flags & FSavedMove_Character::FLAG_Custom_0) != 0;
	bWantsToSlide  = (Flags & FSavedMove_Character::FLAG_Custom_1) != 0;
	bWantsToDeploy = (Flags & FSavedMove_Character::FLAG_Custom_2) != 0;
	bWantsToAim = (Flags & FSavedMove_Character::FLAG_Custom_3) != 0;
}

bool UUCCharacterMovementComponent::IsProxy() const { return CharacterOwner && CharacterOwner->GetLocalRole() == ROLE_SimulatedProxy; }

void UUCCharacterMovementComponent::BlockSprint(float Seconds)
{
	if (const UWorld* W = GetWorld()) SprintBlock.Block(W->GetTimeSeconds(), Seconds, 0.25);
}
bool UUCCharacterMovementComponent::IsSprintBlocked() const { return GetWorld() && SprintBlock.IsBlocked(GetWorld()->GetTimeSeconds()); }

bool UUCCharacterMovementComponent::CanSprint() const
{
	if (!Tuning || !IsMovingOnGround() || IsCrouching() || IsSliding()) return false;
	// The owner already stops asking. This catches clients that keep asking.
	if (CharacterOwner && CharacterOwner->HasAuthority() && !CharacterOwner->IsLocallyControlled() && SprintBlock.IsEnforced(GetWorld()->GetTimeSeconds())) return false;
	const FVector Input2D = Acceleration.GetSafeNormal2D();
	if (Input2D.IsNearlyZero()) return false;
	return UCRules::IsSprintAngle(Tuning->Ground(), FVector::DotProduct(Input2D, UpdatedComponent->GetForwardVector().GetSafeNormal2D()));
}

bool UUCCharacterMovementComponent::IsSprinting() const { return IsProxy() ? bProxySprinting : bWantsToSprint && CanSprint(); }

float UUCCharacterMovementComponent::GetMaxSpeed() const
{
	if (IsInWater() && TraversalTuning) return bWantsToSprint ? TraversalTuning->SwimSprintSpeed : TraversalTuning->SwimSpeed;
	if (!Tuning || MovementMode != MOVE_Walking) return Super::GetMaxSpeed();
	if (IsSliding()) return Tuning->SlideMaxSpeed;
	const FVector Input2D = Acceleration.GetSafeNormal2D();
	const float Fwd = FVector::DotProduct(Input2D, UpdatedComponent->GetForwardVector().GetSafeNormal2D());
	const float Scale = StunScale * (bWantsToAim ? Tuning->AimSpeedScale : 1.f) * (TraversalTuning ? UCRules::WadeScale(TraversalTuning->Water(), GetFeetDepth()) : 1.f);
	return Scale * UCRules::GroundSpeed(Tuning->Ground(), IsCrouching(), IsSprinting(), !Input2D.IsNearlyZero(), Fwd, State.Recovery > 0.f);
}

float UUCCharacterMovementComponent::SpeedFraction() const { return Tuning ? Velocity.Size2D() / FMath::Max(1.f, Tuning->SprintSpeed) : 0.f; }
float UUCCharacterMovementComponent::GetMaxAcceleration() const
{
	const float Base = Super::GetMaxAcceleration();
	return Tuning && MovementMode == MOVE_Walking ? Base * UUCMovementTuning::EvalScale(Tuning->AccelerationBySpeed, SpeedFraction()) : Base;
}
float UUCCharacterMovementComponent::GetMaxBrakingDeceleration() const
{
	const float Base = Super::GetMaxBrakingDeceleration();
	return Tuning && MovementMode == MOVE_Walking ? Base * UUCMovementTuning::EvalScale(Tuning->BrakingBySpeed, SpeedFraction()) : Base;
}
FVector UUCCharacterMovementComponent::NewFallVelocity(const FVector& InitialVelocity, const FVector& Gravity, float DeltaTime) const
{
	FVector V = Super::NewFallVelocity(InitialVelocity, Gravity, DeltaTime);
	if (Tuning) V.Z = FMath::Max(V.Z, static_cast<double>(-Tuning->TerminalFallSpeed));
	return V;
}

bool UUCCharacterMovementComponent::IsWithinCoyoteTime() const { return Tuning && UCRules::InCoyoteTime(State, IsFalling(), Tuning->CoyoteTime); }

bool UUCCharacterMovementComponent::CanAttemptJump() const
{
	if (IsSliding()) return IsJumpAllowed();   // the base class refuses while crouched, and a slide crouches
	return Super::CanAttemptJump() || (IsWithinCoyoteTime() && !bWantsToCrouch);
}

void UUCCharacterMovementComponent::NotifyJumped()
{
	State.bJumped = true;
	if (!State.Slide.bSliding || !Tuning) return;
	const UCRules::FVel2 V = UCRules::Clamp2({Velocity.X * Tuning->SlideJumpBoost, Velocity.Y * Tuning->SlideJumpBoost}, Tuning->SlideMaxSpeed);
	Velocity.X = V.X; Velocity.Y = V.Y;
	UCRules::EndSlide(State.Slide, Tuning->Slide());
	bWantsToCrouch = false;
}

void UUCCharacterMovementComponent::UpdateCharacterStateBeforeMovement(float DeltaSeconds)
{
	if (IsProxy()) { Super::UpdateCharacterStateBeforeMovement(DeltaSeconds); return; }
	UpdateTraversalState(DeltaSeconds);
	if (Tuning)
	{
		State.Recovery = FMath::Max(0.f, State.Recovery - DeltaSeconds);
		if (IsFalling()) State.AirTime += DeltaSeconds;
		else { State.AirTime = 0.f; if (IsMovingOnGround()) State.bJumped = false; }

		const UCRules::FSlideTuning T = Tuning->Slide();
		if (UCRules::StepSlide(State.Slide, T, bWantsToSlide, IsMovingOnGround(), Velocity.Size2D(), DeltaSeconds) == UCRules::ESlideEvent::Entered)
		{
			const UCRules::FVel2 V = UCRules::SlideEntry({Velocity.X, Velocity.Y}, T);
			Velocity.X = V.X; Velocity.Y = V.Y;
			bWantsToCrouch = true;   // lowers the capsule through the normal crouch path
		}
	}
	Super::UpdateCharacterStateBeforeMovement(DeltaSeconds);
}

void UUCCharacterMovementComponent::UpdateCharacterStateAfterMovement(float DeltaSeconds)
{
	Super::UpdateCharacterStateAfterMovement(DeltaSeconds);
	// The server simulates movement itself, so this should never trigger. It is a last line of defence, and a useful signal when it does.
	if (!Tuning || !CharacterOwner || !CharacterOwner->HasAuthority()) return;
	if ((IsFreefalling() || IsGliding()) && TraversalTuning)
	{
		const UCRules::FAirTuning T = TraversalTuning->Air();
		if (UCRules::IsAirSpeedLegal(T, IsGliding() ? UCRules::EAir::Glide : UCRules::EAir::Freefall, {Velocity.X, Velocity.Y, Velocity.Z})) return;
		UE_LOG(LogUCNet, Verbose, TEXT("Air speed %s clamped"), *Velocity.ToCompactString());
		const UCRules::FVel2 S = UCRules::Clamp2({Velocity.X, Velocity.Y}, T.FlareForward);
		Velocity = Velocity.ContainsNaN() ? FVector::ZeroVector : FVector(S.X, S.Y, FMath::Clamp(Velocity.Z, -static_cast<double>(T.DiveFall), 0.0));
		return;
	}
	if (MovementMode != MOVE_Walking) return;
	const double Limit = UCRules::SpeedLimit(Tuning->Ground(), Tuning->Slide(), IsSliding());
	if (Velocity.SizeSquared2D() <= Limit * Limit) return;
	UE_LOG(LogUCNet, Verbose, TEXT("Ground speed %.0f clamped to %.0f"), Velocity.Size2D(), Limit);
	const UCRules::FVel2 V = UCRules::Clamp2({Velocity.X, Velocity.Y}, Limit);
	Velocity.X = V.X; Velocity.Y = V.Y;
}

void UUCCharacterMovementComponent::CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration)
{
	if (Tuning && MovementMode == MOVE_Walking && !IsProxy())
	{
		if (IsSliding())
		{
			// No normal acceleration while sliding: friction, gravity along the slope, light steering.
			UCRules::FVel2 Downhill;
			if (CurrentFloor.IsWalkableFloor())
			{
				const FVector D = FVector::VectorPlaneProject(FVector(0.f, 0.f, GetGravityZ()), CurrentFloor.HitResult.ImpactNormal);
				Downhill = {D.X, D.Y};
			}
			const FVector Steer = Acceleration.GetSafeNormal2D();
			const UCRules::FVel2 V = UCRules::SlideStep({Velocity.X, Velocity.Y}, Tuning->Slide(), Downhill, {Steer.X, Steer.Y}, DeltaTime);
			Velocity.X = V.X; Velocity.Y = V.Y;
			return;
		}
		Friction *= UUCMovementTuning::EvalScale(Tuning->FrictionBySpeed, SpeedFraction());
	}
	Super::CalcVelocity(DeltaTime, Friction, bFluid, BrakingDeceleration);
}

void UUCCharacterMovementComponent::ProcessLanded(const FHitResult& Hit, float RemainingTime, int32 Iterations)
{
	const float ImpactSpeed = FMath::Max(0.f, -Velocity.Z);   // Velocity.Z is still the impact speed here
	State.AirTime = 0.f;
	State.bJumped = false;
	if (Tuning && !IsProxy())
	{
		LastLanding = UCRules::ClassifyLanding(Tuning->Fall(), ImpactSpeed);
		State.Recovery = LastLanding == UCRules::ELanding::Heavy ? Tuning->HeavyLandRecovery : LastLanding == UCRules::ELanding::Hard ? Tuning->HardLandRecovery : 0.f;
	}
	Super::ProcessLanded(Hit, RemainingTime, Iterations);

	// Once only: not while the client replays moves, and not on other players' screens, which get the class by replication.
	if (AUCCharacter* C = Cast<AUCCharacter>(CharacterOwner); C && !C->bClientUpdating && !IsProxy()) C->HandleLandedImpact(ImpactSpeed, Hit);
}

// ===================== Corrections =====================
void FUCMoveResponse::ServerFillResponseData(const UCharacterMovementComponent& Movement, const FClientAdjustment& Adjustment)
{
	Super::ServerFillResponseData(Movement, Adjustment);
	State = static_cast<const UUCCharacterMovementComponent&>(Movement).State;
	Ledge = static_cast<const UUCCharacterMovementComponent&>(Movement).GetLedge();
}
bool FUCMoveResponse::Serialize(UCharacterMovementComponent& Movement, FArchive& Ar, UPackageMap* Map)
{
	if (!Super::Serialize(Movement, Ar, Map)) return false;
	if (IsCorrection())
	{
		uint8 Bits = (State.Slide.bSliding ? 1 : 0) | (State.Slide.bConsumed ? 2 : 0) | (State.bJumped ? 4 : 0) | (State.bDeployHeld ? 8 : 0) | (Ledge.Kind != UCRules::ELedge::None ? 16 : 0) | (State.GlideHeading != 0.f ? 32 : 0);
		Ar.SerializeBits(&Bits, 6);
		if (Ar.IsLoading()) { State.Slide.bSliding = (Bits & 1) != 0; State.Slide.bConsumed = (Bits & 2) != 0; State.bJumped = (Bits & 4) != 0; State.bDeployHeld = (Bits & 8) != 0; State.GlideHeading = 0.f; Ledge = FUCLedgeMove(); }
		Ar << State.Slide.Elapsed << State.Slide.Cooldown << State.AirTime << State.Recovery;
		if (Bits & 32) Ar << State.GlideHeading;
		if (Bits & 16) { uint8 Kind = static_cast<uint8>(Ledge.Kind); Ar << Ledge.Start << Ledge.End << Ledge.Elapsed << Ledge.Seconds << Ledge.ExitSpeed << Kind; Ledge.Kind = static_cast<UCRules::ELedge>(FMath::Min<uint8>(Kind, 3)); }
	}
	return !Ar.IsError();
}
void UUCCharacterMovementComponent::ClientHandleMoveResponse(const FCharacterMoveResponseDataContainer& Response)
{
	if (Response.IsCorrection()) { const FUCMoveResponse& R = static_cast<const FUCMoveResponse&>(Response); ServerState = R.State; ServerLedge = R.Ledge; bHasServerState = true; }
	Super::ClientHandleMoveResponse(Response);
}
bool UUCCharacterMovementComponent::ClientUpdatePositionAfterServerUpdate()
{
	const FNetworkPredictionData_Client_Character* Data = GetPredictionData_Client_Character();
	if (bHasServerState && Data && Data->bUpdatePosition) { State = ServerState; Ledge = ServerLedge; }   // timers then advance again during the replay
	bHasServerState = false;
	// Replaying old moves overwrites the held buttons. Put the current ones back.
	const bool bSprint = bWantsToSprint, bSlide = bWantsToSlide, bDeploy = bWantsToDeploy, bAim = bWantsToAim;
	const bool bResult = Super::ClientUpdatePositionAfterServerUpdate();
	bWantsToSprint = bSprint; bWantsToSlide = bSlide; bWantsToDeploy = bDeploy; bWantsToAim = bAim;
	return bResult;
}

// ===================== Phase 05: freefall / glide / mantle =====================
void UUCCharacterMovementComponent::StartFreefall()
{
	// Server decides; the owning client receives the mode through the normal movement correction/replication path.
	if (CharacterOwner && CharacterOwner->HasAuthority())
	{
		bWantsToDeploy = false; State.bDeployHeld = true;   // the press that left the airship does not open the glider
		SetMovementMode(MOVE_Custom, CMOVE_Freefall);
	}
}

float UUCCharacterMovementComponent::GetHeightAboveGround() const
{
	float MaxTrace = TraversalTuning ? TraversalTuning->GroundTraceLength : 60000.f;
	if (!UpdatedComponent || !GetWorld()) return MaxTrace;
	const FVector Start = UpdatedComponent->GetComponentLocation();
	MaxTrace = FMath::Clamp(static_cast<float>(-GetFeetDepth()), 0.f, MaxTrace);   // water counts as ground: the glider opens over the sea too
	FHitResult Hit;
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCGroundHeight), false, CharacterOwner);
	if (GetWorld()->LineTraceSingleByChannel(Hit, Start, Start - FVector(0, 0, MaxTrace), ECC_Visibility, Q))
	{
		const float HH = CharacterOwner ? CharacterOwner->GetSimpleCollisionHalfHeight() : 0.f;
		return FMath::Max(0.f, Hit.Distance - HH);
	}
	return MaxTrace;
}

double UUCCharacterMovementComponent::GetFeetDepth() const
{
	const UUCTraversalWorld* W = UUCTraversalWorld::Get(this);
	return W && UpdatedComponent && CharacterOwner ? W->DepthAt(UpdatedComponent->GetComponentLocation() - FVector(0, 0, CharacterOwner->GetSimpleCollisionHalfHeight())) : -1e9;
}

void UUCCharacterMovementComponent::UpdateTraversalState(float DeltaSeconds)
{
	if (!TraversalTuning || !CharacterOwner) return;
	const bool bPressed = bWantsToDeploy && !State.bDeployHeld;
	State.bDeployHeld = bWantsToDeploy;

	// Water first: it ends a fall, a dive or a glide.
	const double Depth = GetFeetDepth();
	const UCRules::EWater Wet = UCRules::WaterState(TraversalTuning->Water(), Depth, IsInWater());
	if (!IsInWater() && !IsMantling() && !IsOnLadder() && Wet >= UCRules::EWater::Surface)
	{
		const float Impact = FMath::Max(0.f, -Velocity.Z);
		if (IsSliding()) UCRules::EndSlide(State.Slide, Tuning ? Tuning->Slide() : UCRules::FSlideTuning());
		bWantsToCrouch = false;
		Velocity *= 0.35f;   // water stops a fall without damage
		SetMovementMode(MOVE_Custom, CMOVE_Swim);
		if (!CharacterOwner->bClientUpdating) OnWater.Broadcast(Impact);
		return;
	}
	if (IsInWater())
	{
		if (CharacterOwner->bPressedJump && TryStartLedge(true)) CharacterOwner->bPressedJump = false;
		else TryStartLadder();
		return;
	}

	if (IsFreefalling() || IsGliding())
	{
		// The same rule on client and server: a new press opens or cuts the glider, and low down it opens by itself.
		const UCRules::EAir Was = IsGliding() ? UCRules::EAir::Glide : UCRules::EAir::Freefall, Now = UCRules::NextAir(TraversalTuning->Air(), Was, bPressed, GetHeightAboveGround());
		if (Now == Was) return;
		if (Now == UCRules::EAir::Glide) { State.GlideHeading = Velocity.SizeSquared2D() > 100.f ? Velocity.Rotation().Yaw : UpdatedComponent->GetComponentRotation().Yaw; State.GlideBank = 0.f; }
		SetMovementMode(MOVE_Custom, Now == UCRules::EAir::Glide ? CMOVE_Glide : CMOVE_Freefall);
		return;
	}

	if (!IsOnLadder() && TryStartLadder()) return;
	// Jump is already under way here when it was pressed on the ground, so AirTime 0 means "just left the ground": only a vault may replace the jump.
	if (IsFalling() && CharacterOwner->bPressedJump && !IsSliding() && TryStartLedge(State.AirTime > 0.f)) CharacterOwner->bPressedJump = false;
}

bool UUCCharacterMovementComponent::TryStartLedge(bool bAirborne)
{
	const UUCTraversalTuning* T = TraversalTuning;
	UWorld* W = GetWorld();
	if (!T || !W || !UpdatedComponent || !CharacterOwner || IsCrouching()) return false;
	const UCapsuleComponent* Cap = CharacterOwner->GetCapsuleComponent();
	const float R = Cap->GetScaledCapsuleRadius(), HH = Cap->GetScaledCapsuleHalfHeight();
	const FVector Loc = UpdatedComponent->GetComponentLocation(), Fwd = CharacterOwner->GetActorForwardVector().GetSafeNormal2D(), Feet = Loc - FVector(0, 0, HH);
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCLedge), false, CharacterOwner);
	const FCollisionShape Body = FCollisionShape::MakeCapsule(R * 0.95f, HH * 0.98f);

	// 1) A wall ahead, at shin, waist or chest height: the nearest one counts.
	FHitResult Wall; bool bWall = false;
	for (const float Z : {42.f, 95.f, 150.f})
	{
		FHitResult H; const FVector A = Feet + FVector(0, 0, Z);
		if (W->SweepSingleByChannel(H, A, A + Fwd * T->LedgeReach, FQuat::Identity, ECC_Pawn, FCollisionShape::MakeSphere(10.f), Q) && !H.bStartPenetrating && (!bWall || H.Distance < Wall.Distance)) { Wall = H; bWall = true; }
	}
	if (!bWall || (Wall.GetActor() && Wall.GetActor()->IsA<APawn>())) return false;
	const FVector In = -Wall.ImpactNormal.GetSafeNormal2D();
	if (FVector::DotProduct(In, Fwd) < 0.5f) return false;

	// 2) Its top, and how thick it is there.
	UCRules::FLedgeProbe P; P.bWall = true; P.WallZ = Wall.ImpactNormal.Z;
	P.bNoClimb = Wall.GetActor() && Wall.GetActor()->ActorHasTag(TEXT("UCNoClimb"));
	const FVector Over = Wall.ImpactPoint + In * 8.f;
	FHitResult Top;
	P.bTop = W->LineTraceSingleByChannel(Top, FVector(Over.X, Over.Y, Feet.Z + T->LedgeMaxHeight + 30.f), FVector(Over.X, Over.Y, Feet.Z + 10.f), ECC_Pawn, Q) && !Top.bStartPenetrating;
	if (!P.bTop) return false;
	P.TopZ = Top.ImpactNormal.Z; P.Height = Top.ImpactPoint.Z - Feet.Z;
	const FVector Level(Wall.ImpactPoint.X, Wall.ImpactPoint.Y, Top.ImpactPoint.Z - 6.f), Beyond = Level + In * (T->VaultThickness + 20.f);
	FHitResult Back;
	if (W->LineTraceSingleByChannel(Back, Beyond, Level, ECC_Pawn, Q) && !Back.bStartPenetrating) P.Thickness = T->VaultThickness + 20.f - Back.Distance;

	// 3) The body must fit all the way: straight up, then forward. An overlap test at the end alone would let players slip through thin walls.
	const double TopZ = Top.ImpactPoint.Z + HH + 2.0;
	const FVector Up(Loc.X, Loc.Y, TopZ), Stand = FVector(Wall.ImpactPoint.X, Wall.ImpactPoint.Y, TopZ) + In * (R + 5.f), Far = FVector(Wall.ImpactPoint.X, Wall.ImpactPoint.Y, TopZ) + In * (P.Thickness + R + 10.f);
	P.bUpClear = !W->SweepTestByChannel(Loc + FVector(0, 0, 2), Up, FQuat::Identity, ECC_Pawn, Body, Q);
	P.bForwardClear = !W->SweepTestByChannel(Up, Stand, FQuat::Identity, ECC_Pawn, Body, Q);
	P.bStandClear = P.bForwardClear;
	P.bFarClear = P.Thickness <= T->VaultThickness && !W->SweepTestByChannel(Stand, Far, FQuat::Identity, ECC_Pawn, Body, Q);

	const bool bRunning = FVector::DotProduct(Acceleration.GetSafeNormal2D(), In) > 0.5f;
	const UCRules::ELedge Kind = UCRules::PickLedge(T->Ledge(), P, bAirborne, bRunning);
	if (Kind == UCRules::ELedge::None) return false;
	Ledge.Kind = Kind; Ledge.Start = Loc; Ledge.End = Kind == UCRules::ELedge::VaultOver ? Far : Stand; Ledge.Elapsed = 0.f; Ledge.Seconds = UCRules::LedgeSeconds(Kind, P.Height);
	Ledge.ExitSpeed = Kind == UCRules::ELedge::Mantle ? 0.f : FMath::Min(Velocity.Size2D(), static_cast<double>(Tuning ? Tuning->SprintSpeed : 750.f));   // vaults keep speed
	Velocity = FVector::ZeroVector;
	SetMovementMode(MOVE_Custom, CMOVE_Mantle);
	return true;
}

const AUCLadder* UUCCharacterMovementComponent::FindLadder(float Reach) const
{
	const UUCTraversalWorld* W = UUCTraversalWorld::Get(this);
	if (!W || !UpdatedComponent || !CharacterOwner) return nullptr;
	const FVector Loc = UpdatedComponent->GetComponentLocation();
	const double Feet = Loc.Z - CharacterOwner->GetSimpleCollisionHalfHeight();
	const AUCLadder* Best = nullptr; double BestD = FMath::Square(Reach + CharacterOwner->GetSimpleCollisionRadius());
	for (const TWeakObjectPtr<const AUCLadder>& L : W->Ladders) if (L.IsValid())
	{
		const double Z = Feet - L->GetActorLocation().Z, D = FVector::DistSquared2D(Loc, L->GetActorLocation());
		if (Z > -60.0 && Z < L->Length + 30.0 && D < BestD) { BestD = D; Best = L.Get(); }
	}
	return Best;
}
bool UUCCharacterMovementComponent::TryStartLadder()
{
	if (CharacterOwner->GetWorld()->GetTimeSeconds() < LadderCooldownUntil) return false;
	const AUCLadder* L = FindLadder(40.f);
	if (!L) return false;
	const FVector Out = L->GetActorForwardVector(), Loc = UpdatedComponent->GetComponentLocation();
	const double Feet = Loc.Z - CharacterOwner->GetSimpleCollisionHalfHeight() - L->GetActorLocation().Z;
	const bool bFacingPush = FVector::DotProduct(Acceleration.GetSafeNormal2D(), -Out) > 0.5f && FVector::DotProduct(Loc - L->GetActorLocation(), Out) > 0.0;
	const bool bFromTop = Feet > L->Length - 60.f && bWantsToCrouch;   // crouch at the top edge climbs down
	if (!(bFacingPush && Feet < L->Length - 60.f) && !bFromTop) return false;
	if (bFromTop) bWantsToCrouch = false;
	Velocity = FVector::ZeroVector;
	SetMovementMode(MOVE_Custom, CMOVE_Ladder);
	return true;
}

void UUCCharacterMovementComponent::PhysCustom(float DeltaTime, int32 Iterations)
{
	if (DeltaTime < MIN_TICK_TIME) return;
	switch (CustomMovementMode)
	{
	case CMOVE_Freefall: PhysAir(DeltaTime, true); break;
	case CMOVE_Glide:    PhysAir(DeltaTime, false); break;
	case CMOVE_Mantle:   PhysLedge(DeltaTime); break;
	case CMOVE_Ladder:   PhysLadder(DeltaTime); break;
	case CMOVE_Swim:     PhysSwim(DeltaTime); break;
	default: Super::PhysCustom(DeltaTime, Iterations); break;
	}
}

void UUCCharacterMovementComponent::PhysAir(float DeltaTime, bool bFreefall)
{
	if (!TraversalTuning || !CharacterOwner) { SetMovementMode(MOVE_Falling); return; }
	const FRotator Ctrl = CharacterOwner->GetControlRotation();
	const FVector Input = Acceleration.GetSafeNormal2D(), View = FRotator(0, Ctrl.Yaw, 0).Vector();
	const UCRules::FAirTuning T = TraversalTuning->Air();
	const UCRules::FVec3 V{Velocity.X, Velocity.Y, Velocity.Z};
	UCRules::FVec3 N;
	if (bFreefall) N = UCRules::FreefallVelocity(T, V, FRotator::NormalizeAxis(Ctrl.Pitch), Ctrl.Yaw, {Input.X, Input.Y}, DeltaTime);
	else
	{
		const UCRules::FGlideStep G = UCRules::GlideVelocity(T, V, State.GlideHeading, Ctrl.Yaw, FVector::DotProduct(Input, View), FVector::DotProduct(Input, FVector::CrossProduct(FVector::UpVector, View)), DeltaTime);
		N = G.Velocity; State.GlideHeading = G.Heading; State.GlideBank = G.Bank;
	}
	Velocity = FVector(N.X, N.Y, N.Z);

	const FVector Delta = Velocity * DeltaTime;
	FHitResult Hit(1.f);
	SafeMoveUpdatedComponent(Delta, UpdatedComponent->GetComponentQuat(), true, Hit);
	if (Hit.IsValidBlockingHit())
	{
		if (IsValidLandingSpot(UpdatedComponent->GetComponentLocation(), Hit))
		{
			ProcessLanded(Hit, DeltaTime, 0);   // damage uses impact speed: a glide is harmless, an undeployed dive is lethal
			return;
		}
		HandleImpact(Hit, DeltaTime, Delta);
		SlideAlongSurface(Delta, 1.f - Hit.Time, Hit.Normal, Hit, true);
	}
}

void UUCCharacterMovementComponent::PhysLedge(float DeltaTime)
{
	if (Ledge.Kind == UCRules::ELedge::None) { SetMovementMode(MOVE_Falling); return; }
	Ledge.Elapsed += DeltaTime;
	const FVector Cur = UpdatedComponent->GetComponentLocation();
	const UCRules::FVec3 N = UCRules::LedgePath({Ledge.Start.X, Ledge.Start.Y, Ledge.Start.Z}, {Ledge.End.X, Ledge.End.Y, Ledge.End.Z}, Ledge.Elapsed, Ledge.Seconds);
	FHitResult Hit(1.f);
	SafeMoveUpdatedComponent(FVector(N.X, N.Y, N.Z) - Cur, UpdatedComponent->GetComponentQuat(), true, Hit);
	Velocity = (UpdatedComponent->GetComponentLocation() - Cur) / DeltaTime;   // for animation only
	const bool bDone = Ledge.Elapsed >= Ledge.Seconds;
	if (!Hit.bBlockingHit && !bDone) return;
	// Finished, or something moved into the way (a door, a new wall): drop cleanly.
	const UCRules::ELedge Kind = Ledge.Kind;
	Velocity = Hit.bBlockingHit ? FVector::ZeroVector : (Ledge.End - Ledge.Start).GetSafeNormal2D() * Ledge.ExitSpeed;
	Ledge = FUCLedgeMove();
	SetMovementMode(bDone && !Hit.bBlockingHit && Kind != UCRules::ELedge::VaultOver ? MOVE_Walking : MOVE_Falling);
}

void UUCCharacterMovementComponent::PhysLadder(float DeltaTime)
{
	const AUCLadder* L = FindLadder(60.f);
	if (!L || !TraversalTuning) { SetMovementMode(MOVE_Falling); return; }
	const float HH = CharacterOwner->GetSimpleCollisionHalfHeight(), R = CharacterOwner->GetSimpleCollisionRadius();
	const FVector Out = L->GetActorForwardVector(), Base = L->GetActorLocation() + Out * (R + 8.f), Cur = UpdatedComponent->GetComponentLocation();
	const FVector Input = Acceleration.GetSafeNormal2D();
	float Along = FMath::Clamp(static_cast<float>(Cur.Z - HH - L->GetActorLocation().Z), 0.f, L->Length);
	// Push toward the ladder to climb. Looking down while pushing climbs down, as players expect.
	const float Push = FVector::DotProduct(Input, -Out), Look = FRotator::NormalizeAxis(CharacterOwner->GetControlRotation().Pitch) < -35.f ? -1.f : 1.f;
	const UCRules::ELadderExit Exit = UCRules::StepLadder({L->Length, TraversalTuning->LadderSpeed}, Along, FMath::Abs(Push) > 0.3f ? Push * Look : 0.f, CharacterOwner->bPressedJump, DeltaTime);
	const double Now = GetWorld()->GetTimeSeconds();
	if (Exit == UCRules::ELadderExit::Jump)
	{
		CharacterOwner->bPressedJump = false; LadderCooldownUntil = Now + 0.4;
		Velocity = Out * TraversalTuning->LadderJumpSpeed + FVector(0, 0, TraversalTuning->LadderJumpSpeed * 0.6f);
		SetMovementMode(MOVE_Falling); return;
	}
	const FVector Goal(Base.X, Base.Y, L->GetActorLocation().Z + Along + HH + (Exit == UCRules::ELadderExit::Top ? 6.f : 0.f));
	FHitResult Hit(1.f);
	SafeMoveUpdatedComponent(Goal - Cur, UpdatedComponent->GetComponentQuat(), true, Hit);
	Velocity = (UpdatedComponent->GetComponentLocation() - Cur) / DeltaTime;
	if (Exit == UCRules::ELadderExit::Top) { SafeMoveUpdatedComponent(-Out * (R * 2.f + 25.f), UpdatedComponent->GetComponentQuat(), true, Hit); LadderCooldownUntil = Now + 0.4; Velocity = FVector::ZeroVector; SetMovementMode(MOVE_Falling); }
	else if (Exit == UCRules::ELadderExit::Bottom) { LadderCooldownUntil = Now + 0.4; Velocity = FVector::ZeroVector; SetMovementMode(MOVE_Falling); }
}

void UUCCharacterMovementComponent::PhysSwim(float DeltaTime)
{
	const UUCTraversalWorld* W = UUCTraversalWorld::Get(this);
	if (!W || !TraversalTuning) { SetMovementMode(MOVE_Falling); return; }
	const UCRules::FWaterTuning T = TraversalTuning->Water();
	const FVector Loc = UpdatedComponent->GetComponentLocation();
	const UCRules::FWaterHit Hit = W->Query(Loc);
	const double Depth = GetFeetDepth();
	if (!Hit.bInside || UCRules::WaterState(T, Depth, true) <= UCRules::EWater::Wading)
	{
		FFindFloorResult Floor; FindFloor(Loc, Floor, false);
		SetMovementMode(Floor.IsWalkableFloor() ? MOVE_Walking : MOVE_Falling);
		if (!CharacterOwner->bClientUpdating) OnWater.Broadcast(0.f);
		return;
	}
	const FVector In = Acceleration / FMath::Max(1.f, GetMaxAcceleration());
	const UCRules::FVec3 V = UCRules::SwimVelocity(T, {Velocity.X, Velocity.Y, Velocity.Z}, {In.X, In.Y, In.Z}, bWantsToSprint, Depth, Hit.Flow, DeltaTime);
	Velocity = FVector(V.X, V.Y, V.Z);
	const FVector Delta = Velocity * DeltaTime;
	FHitResult Block(1.f);
	SafeMoveUpdatedComponent(Delta, UpdatedComponent->GetComponentQuat(), true, Block);
	if (!Block.IsValidBlockingHit()) return;
	HandleImpact(Block, DeltaTime, Delta);
	SlideAlongSurface(Delta, 1.f - Block.Time, Block.Normal, Block, true);
}
