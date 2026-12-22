#include "Character/UCTraversalEffects.h"
#include "Audio/UCFeedback.h"
#include "Character/UCActionComponent.h"
#include "Character/UCCharacter.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Components/AudioComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Camera/CameraComponent.h"
#include "Engine/StaticMesh.h"
#include "PhysicalMaterials/PhysicalMaterial.h"
#include "World/UCTraversalWorld.h"
#include "World/UCSky.h"

UUCTraversalEffects::UUCTraversalEffects() { PrimaryComponentTick.bCanEverTick = true; PrimaryComponentTick.bAllowTickOnDedicatedServer = false; }
void UUCTraversalEffects::BeginPlay()
{
	Super::BeginPlay();
	Char = Cast<AUCCharacter>(GetOwner());
	if (!Char || GetNetMode() == NM_DedicatedServer) return;
	Char->OnLandedImpact.AddWeakLambda(this, [this](float, EUCLandingKind K) { UCCue::Play(this, K == EUCLandingKind::Heavy ? TEXT("Land_Heavy") : K == EUCLandingKind::Hard ? TEXT("Land_Hard") : TEXT("Land_Soft"), Char->GetActorLocation()); });
	if (Char->Actions) Char->Actions->OnCue.AddWeakLambda(this, [this](EUCAnimCue C) { if (C == EUCAnimCue::FootLeft || C == EUCAnimCue::FootRight) Footstep(); });
	if (const UUCFeedbackSet* S = UCCue::Set()) if (const FUCCue* C = S->Cues.Find(TEXT("Wind_Loop")); C && C->Sound) { Wind = UGameplayStatics::SpawnSoundAttached(C->Sound, Char->GetRootComponent(), NAME_None, FVector::ZeroVector, EAttachLocation::KeepRelativeOffset, false, 0.f); if (Wind) Wind->bAutoDestroy = false; }
}
void UUCTraversalEffects::Footstep()
{
	const UUCCharacterMovementComponent& M = *Char->GetUCMovement();
	const double Depth = M.GetFeetDepth();
	const FVector At = Char->GetActorLocation() - FVector(0, 0, Char->GetSimpleCollisionHalfHeight());
	const UPhysicalMaterial* P = M.CurrentFloor.HitResult.PhysMaterial.Get();
	const FName Cue = Depth > 5.0 ? FName(TEXT("Step_Water")) : AUCSkyManager::Wetness(this) > 0.5f ? FName(TEXT("Step_Wet")) : FName(*FString::Printf(TEXT("Step_%d"), P ? static_cast<int32>(P->SurfaceType.GetValue()) : 0));
	UCCue::Play(this, Cue, At, FRotator::ZeroRotator, Char->bIsCrouched ? 0.25f : M.IsSprinting() ? 1.f : 0.6f, 3000.f);
}
void UUCTraversalEffects::StepGlider(float Dt, bool bOpen)
{
	Open = FMath::FInterpConstantTo(Open, bOpen ? 1.f : 0.f, Dt, 3.5f);   // 0.3 s to open or fold
	if (Open <= 0.f) { if (Wing) Wing->SetVisibility(false); return; }
	if (!Wing)
	{
		Wing = NewObject<UStaticMeshComponent>(Char);
		Wing->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")));
		Wing->SetupAttachment(Char->GetRootComponent()); Wing->SetCollisionEnabled(ECollisionEnabled::NoCollision); Wing->RegisterComponent();
	}
	Wing->SetVisibility(!Char->HasGliderMesh());
	Wing->SetRelativeScale3D(FVector(1.1f, 0.2f + 3.6f * Open, 0.05f));
	Wing->SetRelativeLocationAndRotation(FVector(0, 0, 125), FRotator(8.f, 0.f, Char->GetUCMovement()->GetGlideBank()));
}
void UUCTraversalEffects::TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn)
{
	Super::TickComponent(Dt, Tick, Fn);
	if (!Char) return;
	const UUCCharacterMovementComponent& M = *Char->GetUCMovement();
	const FVector V = Char->GetVelocity(), At = Char->GetActorLocation();
	const double Depth = M.GetFeetDepth();

	// Wind follows speed; the local camera also gets it from looking down in a dive.
	if (Wind) { const bool bAir = M.IsFreefalling() || M.IsGliding(); Wind->SetVolumeMultiplier(FMath::FInterpTo(Wind->VolumeMultiplier, bAir ? FMath::Clamp(V.Size() / 5500.f, 0.15f, 1.f) : 0.f, Dt, 4.f)); Wind->SetPitchMultiplier(0.8f + 0.5f * FMath::Clamp(V.Size() / 5500.f, 0.f, 1.f)); if (bAir && !Wind->IsPlaying()) Wind->Play(); else if (!bAir && Wind->VolumeMultiplier < 0.01f) Wind->Stop(); }

	const uint8 Mode = M.MovementMode == MOVE_Custom ? M.CustomMovementMode : 0;
	if (Mode != LastMode)
	{
		static const TMap<uint8, FName> Begin = {{CMOVE_Freefall, TEXT("Freefall_Start")}, {CMOVE_Glide, TEXT("Glider_Open")}, {CMOVE_Mantle, TEXT("Ledge_Grab")}, {CMOVE_Ladder, TEXT("Ladder_Grab")}};
		if (const FName* C = Begin.Find(Mode)) UCCue::Play(this, *C, At);
		if (LastMode == CMOVE_Glide && Mode != CMOVE_Glide) UCCue::Play(this, TEXT("Glider_Close"), At);
		LastMode = Mode;
	}
	StepGlider(Dt, M.IsGliding());

	// Water: splash by speed, ripples while moving, bubbles below the surface.
	const bool bWet = Depth > 30.0 && Depth < 5000.0, bUnder = M.IsHeadUnderwater();
	const FVector Surface(At.X, At.Y, At.Z - Char->GetSimpleCollisionHalfHeight() + Depth);
	if (bWet && !bWasWet) UCCue::Play(this, TEXT("Water_Splash"), Surface, FRotator::ZeroRotator, FMath::Max(0.1f, UCRules::SplashStrength(FMath::Max(0.0, -V.Z) / (M.IsInWater() ? 0.35 : 1.0))));
	if (bWet && !bUnder && V.SizeSquared2D() > 2500.0 && (NextRipple -= Dt) <= 0.f) { NextRipple = 0.35f; UCCue::Play(this, TEXT("Water_Ripple"), Surface, FRotator::ZeroRotator, FMath::Min(1.0, V.Size2D() / 550.0), 4000.f); }
	if (bUnder && (NextRipple -= Dt) <= 0.f) { NextRipple = 1.2f; UCCue::Play(this, TEXT("Water_Bubbles"), Char->GetPawnViewLocation(), FRotator::ZeroRotator, 0.5f, 3000.f); }
	bWasWet = bWet;

	// No clips yet: steps by distance. With clips, the FootLeft and FootRight notifies call Footstep instead.
	if (M.IsMovingOnGround() && !M.IsSliding() && !Char->GetMesh()->GetSkeletalMeshAsset()) { Walked += V.Size2D() * Dt; if (Walked > (M.IsSprinting() ? 210.f : 160.f)) { Walked = 0.f; Footstep(); } }
	if (M.IsOnLadder()) { Walked += FMath::Abs(V.Z) * Dt; if (Walked > 70.f) { Walked = 0.f; UCCue::Play(this, TEXT("Ladder_Step"), At, FRotator::ZeroRotator, 0.6f, 3000.f); } }

	if (!Char->IsLocallyControlled() || !Char->FollowCamera) return;
	const UUCTraversalWorld* W = UUCTraversalWorld::Get(this);
	const bool bLens = W && W->DepthAt(Char->FollowCamera->GetComponentLocation()) > 0.0;
	if (bLens == bWasUnder) return;
	bWasUnder = bLens;
	FPostProcessSettings& PP = Char->FollowCamera->PostProcessSettings;
	PP.bOverride_SceneColorTint = PP.bOverride_DepthOfFieldFstop = bLens;
	PP.SceneColorTint = bLens ? FLinearColor(0.35f, 0.75f, 0.85f) : FLinearColor::White;
	UCCue::Play(this, bLens ? TEXT("Water_Under") : TEXT("Water_Surface"), At);
}
