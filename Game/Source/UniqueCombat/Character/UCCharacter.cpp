#include "Character/UCCharacter.h"
#include "Character/UCActionComponent.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Character/UCInputConfig.h"
#include "Character/UCTraversalEffects.h"
#include "Character/UCTraversalTuning.h"
#include "Camera/UCCameraRig.h"
#include "Camera/UCSpringArm.h"
#include "Combat/UCHealthComponent.h"
#include "Combat/UCThrown.h"
#include "Core/UCClasses.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Rules/Camera.h"
#include "Camera/CameraComponent.h"
#include "Camera/PlayerCameraManager.h"
#include "GameFramework/GameStateBase.h"
#include "GameFramework/PlayerController.h"
#include "Net/UnrealNetwork.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "EnhancedInputComponent.h"
#include "InputActionValue.h"
#include "Kismet/GameplayStatics.h"
#include "Core/UCDamageTypes.h"
#include "Vehicles/UCVehicle.h"
#include "Core/UCLog.h"
#include "Core/UCSettings.h"

AUCCharacter::AUCCharacter(const FObjectInitializer& OI)
	: Super(OI.SetDefaultSubobjectClass<UUCCharacterMovementComponent>(ACharacter::CharacterMovementComponentName))
{
	PrimaryActorTick.bCanEverTick = true;
	bReplicates = true;
	SetReplicateMovement(true);
	UCMovement = Cast<UUCCharacterMovementComponent>(GetCharacterMovement());
	UCMovement->NavAgentProps.bCanCrouch = true;
	UCMovement->bOrientRotationToMovement = false;
	bUseControllerRotationYaw = true;           // third-person shooter: body follows camera yaw

	SpringArm = CreateDefaultSubobject<UUCSpringArm>(TEXT("SpringArm"));
	SpringArm->SetupAttachment(GetCapsuleComponent());
	SpringArm->bUsePawnControlRotation = true;
	SpringArm->bDoCollisionTest = true;
	SpringArm->ProbeSize = 12.f;
	SpringArm->ProbeChannel = ECC_Camera;
	FollowCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
	FollowCamera->SetupAttachment(SpringArm, USpringArmComponent::SocketName);
	FollowCamera->bUsePawnControlRotation = false;
	CameraRig = CreateDefaultSubobject<UUCCameraRig>(TEXT("CameraRig"));
	TraversalEffects = CreateDefaultSubobject<UUCTraversalEffects>(TEXT("TraversalEffects"));
	Actions = CreateDefaultSubobject<UUCActionComponent>(TEXT("Actions"));
	// 100 characters: far or hidden ones animate at a lower rate, and the server does not animate at all (hits use the capsule).
	GetMesh()->bEnableUpdateRateOptimizations = true;
	GetMesh()->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::OnlyTickMontagesWhenNotRendered;
}

void AUCCharacter::PostInitializeComponents()
{
	Super::PostInitializeComponents();
	if (!Tuning)
	{
		// Fallback so the game is playable before DA_MovementTuning exists: class defaults equal the spec values.
		Tuning = NewObject<UUCMovementTuning>(this, TEXT("RuntimeDefaultTuning"));
		UE_LOG(LogUCCharacter, Warning, TEXT("AUCCharacter: no Tuning asset assigned; using built-in defaults."));
	}
	if (!InputConfig && !IsRunningDedicatedServer()) InputConfig = UUCInputConfig::GetDefaultConfig();   // playable without input assets
	if (!TraversalTuning) TraversalTuning = NewObject<UUCTraversalTuning>(this, TEXT("RuntimeDefaultTraversal"));
	UCMovement->SetTraversalTuning(TraversalTuning);
	if (Tuning)
	{
		UCMovement->SetTuning(Tuning);
		JumpMaxHoldTime = Tuning->JumpMaxHoldTime;
		JumpMaxCount = Tuning->bAllowDoubleJump ? 2 : 1;
	}
}

void AUCCharacter::BeginPlay()
{
	Super::BeginPlay();
	if (IsLocallyControlled())
	{
		const UUCSettings* Options = UUCSettings::Get();
		LookSensitivity = Options->LookSensitivity;
		AdsSensitivityMultiplier = Options->AdsSensitivity;
		CameraRig->bReduceMotion = Options->bReduceMotion;
		if (APlayerController* PC = Cast<APlayerController>(GetController()))
			if (PC->PlayerCameraManager) { PC->PlayerCameraManager->ViewPitchMin = -80.f; PC->PlayerCameraManager->ViewPitchMax = 80.f; }
	}
}

void AUCCharacter::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME_CONDITION(AUCCharacter, bIsAiming, COND_SkipOwner);   // owner predicts its own aim state
	DOREPLIFETIME(AUCCharacter, StunEnds); DOREPLIFETIME(AUCCharacter, StunScale);
	DOREPLIFETIME(AUCCharacter, Ride); DOREPLIFETIME(AUCCharacter, Seat);
	DOREPLIFETIME_CONDITION(AUCCharacter, MoveBits, COND_SimulatedOnly);
	DOREPLIFETIME_CONDITION(AUCCharacter, LandingEvent, COND_SimulatedOnly);
}

bool AUCCharacter::CanAim() const
{
	// Sprinting does not refuse aiming: aiming ends the sprint (UUCMovementTuning::bAimingStopsSprint).
	return UCMovement && !UCMovement->IsSliding() && UCMovement->MovementMode != MOVE_Custom && (!Ride || Seat != 0);   // not in the sky, on a ledge, on a ladder or in water
}

void AUCCharacter::OnRep_Aiming() {}   // animation (AnimBP) reads bIsAiming; nothing else to do

bool AUCCharacter::CanJumpInternal_Implementation() const
{
	// Coyote time: allow a jump shortly after walking off a ledge. Validated identically on the server.
	if (Super::CanJumpInternal_Implementation()) return true;
	return UCMovement && UCMovement->IsWithinCoyoteTime() && !bIsCrouched;
}

void AUCCharacter::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	UCMovement->StunScale = IsStunned() ? StunScale : 1.f;
	if (bIsAiming && !CanAim())
	{
		bIsAiming = false;   // slide/air cancels aiming locally and on the server
		UCMovement->bWantsToAim = false;
	}
	if (HasAuthority() && !IsLocallyControlled()) bIsAiming = UCMovement->bWantsToAim && CanAim();   // SERVER decides
	if (bIsAiming && GetLocalRole() != ROLE_SimulatedProxy) StopSprint(EUCSprintStop::Aim, 0.1f);
	if (IsLocallyControlled() && IsPlayerControlled()) TickOwnerInput(DeltaSeconds);
	TickMoveEvents();

	if (CrouchBlend != 0.f)
	{
		CrouchBlend = FMath::FInterpConstantTo(CrouchBlend, 0.f, DeltaSeconds, CrouchBlendSpeed);
		SpringArm->SetRelativeLocation(FVector(0.f, 0.f, CrouchBlend));
	}
}

void AUCCharacter::TickOwnerInput(float Dt)
{
	UCMovement->bWantsToSprint = SprintHeld.bOn && !UCMovement->IsSprintBlocked();
	TickDriving();
	SwayAmount = FMath::FInterpTo(SwayAmount, SwayGoal, Dt, 4.f);
	if (Controller && (SwayAmount > 0.001f || !SwayWas.IsZero()))
	{
		const UCRules::FSway S = UCRules::ScopeSway(GetUniqueID(), GetWorld()->GetTimeSeconds(), SwayAmount); const FVector2D Sway = SwayAmount > 0.001f ? FVector2D(S.X, S.Y) : FVector2D::ZeroVector;
		Controller->SetControlRotation(Controller->GetControlRotation() + FRotator(Sway.Y - SwayWas.Y, Sway.X - SwayWas.X, 0)); SwayWas = Sway;
	}
	if (JumpBuffer.Step(Dt) && !bJumpHeld) StopJumping();
	// A crouch pressed just before landing still starts the slide.
	if (SlideBuffer.Step(Dt) && !UCMovement->IsSliding()) UCMovement->bWantsToSlide = false;
	// Toggled crouch: standing up from a finished slide or a jump must clear the toggle, or the next press would do nothing.
	if (UUCSettings::Get()->bToggleCrouch && CrouchHeld.bOn && !UCMovement->bWantsToCrouch && !SlideBuffer.IsLive()) { CrouchHeld.bOn = false; UCMovement->bWantsToSlide = false; }
	if (UUCSettings::Get()->bToggleSprint && SprintHeld.bOn && UCMovement->GetCurrentAcceleration().IsNearlyZero()) SprintHeld.bOn = false;   // stopping ends a toggled sprint
}

void AUCCharacter::TickMoveEvents()
{
	const bool bSprint = UCMovement->IsSprinting(), bSlide = UCMovement->IsSliding();
	if (HasAuthority()) { const FVector In = GetMoveInput(); MoveBits = UCRules::PackMoveBits({bSprint, bSlide, In.SizeSquared2D() > 0.01, static_cast<float>(In.Rotation().Yaw)}); }
	if (bSprint != bWasSprinting) { bWasSprinting = bSprint; OnSprintChanged.Broadcast(bSprint); }
	if (bSlide != bWasSliding) { bWasSliding = bSlide; OnSlideChanged.Broadcast(bSlide); }
}
void AUCCharacter::OnRep_MoveBits() { const UCRules::FMoveBits M = UCRules::UnpackMoveBits(MoveBits); UCMovement->SetProxyState(M.bSprint, M.bSlide); }
FVector AUCCharacter::GetMoveInput() const
{
	if (GetLocalRole() != ROLE_SimulatedProxy) return UCMovement->GetCurrentAcceleration().GetSafeNormal();
	const UCRules::FMoveBits M = UCRules::UnpackMoveBits(MoveBits);
	return M.bInput ? FRotator(0.f, M.Yaw, 0.f).Vector() : FVector::ZeroVector;
}
void AUCCharacter::OnRep_Landing()
{
	if (!HasActorBegunPlay()) return;   // an old landing, received when this character first became relevant
	const EUCLandingKind Kind = static_cast<EUCLandingKind>(FMath::Min(LandingEvent & 3, 2));
	OnLandedImpact.Broadcast(Kind == EUCLandingKind::Heavy ? Tuning->HardLandMaxSpeed + 1.f : Kind == EUCLandingKind::Hard ? Tuning->HardLandMaxSpeed : Tuning->SoftLandMaxSpeed, Kind);
}

void AUCCharacter::StopSprint(EUCSprintStop Why, float Seconds)
{
	if (!Tuning || !UCMovement) return;
	const bool bApplies = Why == EUCSprintStop::Fire ? Tuning->bFiringStopsSprint : Why == EUCSprintStop::Aim ? Tuning->bAimingStopsSprint : Tuning->bReloadingStopsSprint;
	if (bApplies) UCMovement->BlockSprint(Seconds);
}
void AUCCharacter::OnJumped_Implementation()
{
	Super::OnJumped_Implementation();
	UCMovement->NotifyJumped();
}
void AUCCharacter::OnStartCrouch(float HalfHeightAdjust, float ScaledHalfHeightAdjust)
{
	Super::OnStartCrouch(HalfHeightAdjust, ScaledHalfHeightAdjust);
	CrouchBlend += ScaledHalfHeightAdjust;   // the capsule centre just dropped by this much
	CrouchBlendSpeed = ScaledHalfHeightAdjust / FMath::Max(0.01f, Tuning ? Tuning->CrouchBlendTime : 0.15f);
	OnCrouchChanged.Broadcast(true);
}
void AUCCharacter::OnEndCrouch(float HalfHeightAdjust, float ScaledHalfHeightAdjust)
{
	Super::OnEndCrouch(HalfHeightAdjust, ScaledHalfHeightAdjust);
	CrouchBlend -= ScaledHalfHeightAdjust;
	CrouchBlendSpeed = ScaledHalfHeightAdjust / FMath::Max(0.01f, Tuning ? Tuning->CrouchBlendTime : 0.15f);
	OnCrouchChanged.Broadcast(false);
}

void AUCCharacter::SetupPlayerInputComponent(UInputComponent* PIC)
{
	Super::SetupPlayerInputComponent(PIC);
	UEnhancedInputComponent* EIC = Cast<UEnhancedInputComponent>(PIC);
	if (!EIC || !InputConfig) return;
	const auto Press = [&](const TCHAR* Name, void (AUCCharacter::*Down)(), void (AUCCharacter::*Up)())
	{
		const UInputAction* A = InputConfig->Find(Name);
		if (!A) return;
		EIC->BindAction(A, ETriggerEvent::Started, this, Down);
		if (Up) { EIC->BindAction(A, ETriggerEvent::Completed, this, Up); EIC->BindAction(A, ETriggerEvent::Canceled, this, Up); }
	};
	if (const UInputAction* A = InputConfig->Find(TEXT("MoveStick"))) EIC->BindAction(A, ETriggerEvent::Triggered, this, &AUCCharacter::InputMove);
	const TCHAR* Ways[] = {TEXT("MoveForward"), TEXT("MoveBack"), TEXT("MoveLeft"), TEXT("MoveRight")};
	for (int32 i = 0; i < 4; ++i) if (const UInputAction* A = InputConfig->Find(Ways[i])) EIC->BindAction(A, ETriggerEvent::Triggered, this, &AUCCharacter::InputMoveKey, i);
	if (const UInputAction* A = InputConfig->Find(TEXT("LookMouse"))) EIC->BindAction(A, ETriggerEvent::Triggered, this, &AUCCharacter::InputLook, false);
	if (const UInputAction* A = InputConfig->Find(TEXT("LookStick"))) EIC->BindAction(A, ETriggerEvent::Triggered, this, &AUCCharacter::InputLook, true);
	if (const UInputAction* A = InputConfig->Find(TEXT("SwimUp"))) { EIC->BindAction(A, ETriggerEvent::Triggered, this, &AUCCharacter::InputSwim, 1.f); EIC->BindAction(A, ETriggerEvent::Completed, this, &AUCCharacter::InputSwimEnd); }
	if (const UInputAction* A = InputConfig->Find(TEXT("SwimDown"))) EIC->BindAction(A, ETriggerEvent::Triggered, this, &AUCCharacter::InputSwim, -1.f);
	Press(TEXT("Jump"), &AUCCharacter::InputJumpStarted, &AUCCharacter::InputJumpCompleted);
	Press(TEXT("Sprint"), &AUCCharacter::InputSprintStarted, &AUCCharacter::InputSprintCompleted);
	Press(TEXT("Crouch"), &AUCCharacter::InputCrouchStarted, &AUCCharacter::InputCrouchCompleted);
	Press(TEXT("Aim"), &AUCCharacter::InputAimStarted, &AUCCharacter::InputAimCompleted);
	Press(TEXT("SwapShoulder"), &AUCCharacter::InputSwapShoulder, nullptr);
	if (const UInputAction* A = InputConfig->Find(TEXT("ExitVehicle"))) EIC->BindActionValueLambda(A, ETriggerEvent::Started, [this](const FInputActionValue&) { ServerLeaveVehicle(); });
	if (const UInputAction* A = InputConfig->Find(TEXT("NextSeat"))) EIC->BindActionValueLambda(A, ETriggerEvent::Started, [this](const FInputActionValue&) { if (Ride) for (int32 i = 1; i < Ride->Seats.Num(); ++i) { const int32 To = (Seat + i) % Ride->Seats.Num(); if (!Ride->Seats[To]) { ServerChangeSeat(static_cast<uint8>(To)); break; } } });
	Press(TEXT("Deploy"), &AUCCharacter::InputDeployStarted, &AUCCharacter::InputDeployCompleted);
}

void AUCCharacter::InputMoveKey(const FInputActionValue& V, int32 Way)
{
	static const FVector2D Axis[] = {{0, 1}, {0, -1}, {-1, 0}, {1, 0}};
	if (V.Get<bool>()) InputMove(FInputActionValue(Axis[Way & 3]));
}
double AUCCharacter::ServerClock() const { const AGameStateBase* GS = GetWorld() ? GetWorld()->GetGameState() : nullptr; return GS ? GS->GetServerWorldTimeSeconds() : 0.0; }
void AUCCharacter::Stun(float Seconds, float SpeedScale)
{
	const double Now = ServerClock(); if (!HasAuthority() || Now < StunEnds + 0.5) return;
	StunEnds = Now + FMath::Clamp(Seconds, 0.f, 2.f); StunScale = SpeedScale; UCMovement->StunScale = SpeedScale; ForceNetUpdate();
}
bool AUCCharacter::IsStunned() const { return ServerClock() < StunEnds; }
void AUCCharacter::ClientFlash_Implementation(float Strength, float Seconds) { FlashStrength = FMath::Clamp(Strength, 0.f, 1.f); FlashSeconds = FMath::Max(0.1f, Seconds); FlashUntil = GetWorld()->GetTimeSeconds() + Seconds; }
void AUCCharacter::SetRide(AUCVehicle* V, int32 InSeat) { Ride = V; Seat = static_cast<uint8>(InSeat); OnRep_Ride(); ForceNetUpdate(); }
void AUCCharacter::OnRep_Ride()
{
	const bool bIn = Ride != nullptr;
	SetActorEnableCollision(!bIn); UCMovement->SetComponentTickEnabled(!bIn); bUseControllerRotationYaw = !bIn;
	if (bIn) { UCMovement->StopMovementImmediately(); UCMovement->SetMovementMode(MOVE_None); AttachToActor(Ride, FAttachmentTransformRules::KeepWorldTransform); SetActorRelativeTransform(Ride->SeatTransform(Seat)); }
	else { DetachFromActor(FDetachmentTransformRules::KeepWorldTransform); UCMovement->SetMovementMode(MOVE_Falling); }
	AUCPlayerController* PC = Cast<AUCPlayerController>(GetController());
	const bool bContext = bIn && PC && PC->IsLocalController();
	if (bContext == bRideContext || !PC) return;
	bRideContext = bContext; if (bContext) PC->PushInputContext(EUCInputContext::Vehicle); else PC->PopInputContext(EUCInputContext::Vehicle);
}
void AUCCharacter::ServerLeaveVehicle_Implementation() { if (Ride && SeatLimit.Take(GetWorld()->GetTimeSeconds())) Ride->Leave(*this, false); }
void AUCCharacter::ServerChangeSeat_Implementation(uint8 To) { if (Ride && To < 8 && SeatLimit.Take(GetWorld()->GetTimeSeconds())) Ride->ChangeSeat(*this, To); }
void AUCCharacter::EndPlay(const EEndPlayReason::Type Reason)
{
	if (HasAuthority() && Ride) { const int32 i = Ride->Seats.IndexOfByKey(this); if (i != INDEX_NONE) Ride->Seats[i] = nullptr; }
	Super::EndPlay(Reason);
}
void AUCCharacter::TickDriving()
{
	CameraRig->ExtraArm = Ride ? 380.f : 0.f;
	const APlayerController* PC = Cast<APlayerController>(GetController()); const UUCInputSettings* Keys = UUCInputSettings::Get(PC);
	if (!Ride || Seat != 0 || !PC || !Keys) return;
	const auto On = [&](const TCHAR* Name) { const FKey K = Keys->GetKey(Name, false), G = Keys->GetKey(Name, true); return FMath::Max(K.IsValid() && PC->IsInputKeyDown(K) ? 1.f : 0.f, !G.IsValid() ? 0.f : G.IsAxis1D() ? PC->GetInputAnalogKeyState(G) : PC->IsInputKeyDown(G) ? 1.f : 0.f); };
	const UCRules::FStick2 Pad = UCRules::StickResponse(PC->GetInputAnalogKeyState(EKeys::Gamepad_LeftX), 0.f, 0.12f, 1.4f);
	Ride->SetInput(On(TEXT("VehicleForward")) - On(TEXT("VehicleBack")), FMath::Clamp(On(TEXT("VehicleRight")) - On(TEXT("VehicleLeft")) + Pad.X, -1.f, 1.f), On(TEXT("Handbrake")) > 0.5f);
}
void AUCCharacter::InputSwim(const FInputActionValue& V, float Up) 
{
	if (!V.Get<bool>()) return;
	AddMovementInput(FVector::UpVector, Up);
	if (Up > 0.f) Jump();   // also climbs out onto a ledge; the movement rules decide
}

void AUCCharacter::InputMove(const FInputActionValue& V)
{
	const FVector2D A = V.Get<FVector2D>();
	const FRotator Yaw(0.f, GetControlRotation().Yaw, 0.f);
	AddMovementInput(UCMovement->IsInWater() ? GetControlRotation().Vector() : FRotationMatrix(Yaw).GetUnitAxis(EAxis::X), A.Y);   // swimming follows the view, so looking down dives
	AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::Y), A.X);
}

void AUCCharacter::RefreshAssistTarget()
{
	const double Now = GetWorld()->GetTimeSeconds();
	if (Now < NextAssist) return;
	NextAssist = Now + 0.1;
	AssistTarget = nullptr;
	const FVector Eye = GetPawnViewLocation(), View = GetControlRotation().Vector();
	double Best = FMath::Cos(FMath::DegreesToRadians(5.0));
	for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It)
	{
		const UUCHealthComponent* H = *It != this ? It->FindComponentByClass<UUCHealthComponent>() : nullptr;
		const FVector To = It->GetActorLocation() + FVector(0, 0, 30) - Eye;
		if (!H || !H->IsAlive() || It->IsHidden() || To.SizeSquared() > FMath::Square(8000.0) || AUCPlayerState::AreTeammates(this, *It)) continue;
		const double D = FVector::DotProduct(To.GetSafeNormal(), View);
		FCollisionQueryParams Q(SCENE_QUERY_STAT(UCAssist), false, this); Q.AddIgnoredActor(*It);
		if (D > Best && !AUCThrown::IsSmoked(GetWorld(), Eye, Eye + To) && !GetWorld()->LineTraceTestByChannel(Eye, Eye + To, ECC_Visibility, Q)) { Best = D; AssistTarget = *It; }   // never through walls or smoke
	}
}
float AUCCharacter::ApplyAimAssist(float StickLength, float Dt)
{
	if (!UUCSettings::Get()->bAimAssist) return 1.f;
	RefreshAssistTarget();
	const AUCCharacter* T = AssistTarget.Get();
	if (!T || !Controller) return 1.f;
	const FVector To = T->GetActorLocation() + FVector(0, 0, 30) - GetPawnViewLocation();
	const FRotator Err = (To.Rotation() - GetControlRotation()).GetNormalized();
	const UCRules::FAssist A = UCRules::AimAssist(UCRules::FAssistTuning(), Err.Yaw, Err.Pitch, To.Size(), true, StickLength, Dt);
	Controller->SetControlRotation(GetControlRotation() + FRotator(A.Pitch, A.Yaw, 0.f));
	return A.Scale;
}
void AUCCharacter::InputLook(const FInputActionValue& V, bool bStick)
{
	const FVector2D A = V.Get<FVector2D>();
	const float Assist = bStick ? ApplyAimAssist(FMath::Min(1.0, A.Size()), GetWorld()->GetDeltaSeconds()) : 1.f;
	const float S = Assist * LookSensitivity * (bIsAiming ? AdsSensitivityMultiplier * CameraRig->GetZoomSensitivity() : 1.f);
	AddControllerYawInput(A.X * S);
	AddControllerPitchInput(A.Y * S);
}

void AUCCharacter::InputJumpStarted()
{
	bJumpHeld = true;
	if (IsStunned()) return;
	JumpBuffer.Press(Tuning ? Tuning->JumpBufferTime : 0.12f);
	Jump();
}

void AUCCharacter::InputJumpCompleted()
{
	bJumpHeld = false;
	if (!JumpBuffer.IsLive()) StopJumping();   // otherwise the tick ends it when the buffer runs out
}

void AUCCharacter::InputSprintStarted()   { SprintHeld.Press(UUCSettings::Get()->bToggleSprint); }
void AUCCharacter::InputSprintCompleted() { SprintHeld.Release(UUCSettings::Get()->bToggleSprint); }

void AUCCharacter::InputCrouchStarted()
{
	if (!CrouchHeld.Press(UUCSettings::Get()->bToggleCrouch)) { ReleaseCrouch(); return; }
	// Sprint + crouch asks for a slide. The shared rules decide; if they refuse, this is an ordinary crouch.
	if (SprintHeld.bOn) { UCMovement->bWantsToSlide = true; SlideBuffer.Press(Tuning ? Tuning->SlideBufferTime : 0.12f); }
	Crouch();
}
void AUCCharacter::InputCrouchCompleted() { if (!CrouchHeld.Release(UUCSettings::Get()->bToggleCrouch)) ReleaseCrouch(); }
void AUCCharacter::ReleaseCrouch()
{
	UCMovement->bWantsToSlide = false;
	SlideBuffer.Clear();
	UnCrouch();   // the movement component stays crouched while a ceiling is above
}

EUCLandingKind AUCCharacter::ClassifyLanding(float ImpactSpeed) const { return Tuning ? static_cast<EUCLandingKind>(UCRules::ClassifyLanding(Tuning->Fall(), ImpactSpeed)) : EUCLandingKind::Soft; }

void AUCCharacter::HandleLandedImpact(float ImpactSpeed, const FHitResult& Hit)
{
	// Fall damage is decided ONLY on the server. Phase 10 replaces ApplyDamage with the GAS damage pipeline.
	if (HasAuthority() && Tuning)
	{
		LandingEvent = static_cast<uint8>(((LandingEvent >> 2) + 1) << 2) | static_cast<uint8>(ClassifyLanding(ImpactSpeed));
		const float Damage = Tuning->ComputeFallDamage(ImpactSpeed);
		if (Damage > 0.f)
			UGameplayStatics::ApplyDamage(this, Damage, GetController(), this, UUCDamageType_BypassShield::StaticClass());
	}
	OnLandedImpact.Broadcast(ImpactSpeed, ClassifyLanding(ImpactSpeed));
}

void AUCCharacter::InputAimStarted()
{
	const bool bOn = AimHeld.Press(UUCSettings::Get()->bToggleAim) && CanAim();
	if (!bOn) AimHeld.bOn = false;
	if (bOn == bIsAiming) return;
	bIsAiming = UCMovement->bWantsToAim = bOn;   // local prediction; the flag travels with the next move
}

void AUCCharacter::InputAimCompleted()
{
	if (AimHeld.Release(UUCSettings::Get()->bToggleAim) || !bIsAiming) return;
	bIsAiming = UCMovement->bWantsToAim = false;
}

void AUCCharacter::InputSwapShoulder() { if (CameraRig) CameraRig->SwapShoulder(); }
void AUCCharacter::InputDeployStarted()   { UCMovement->bWantsToDeploy = true; }
void AUCCharacter::InputDeployCompleted() { UCMovement->bWantsToDeploy = false; }
