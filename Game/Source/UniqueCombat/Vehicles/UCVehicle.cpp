#include "Vehicles/UCVehicle.h"
#include "Audio/UCFeedback.h"
#include "Character/UCCharacter.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Combat/UCBlast.h"
#include "Combat/UCHealthComponent.h"
#include "Components/AudioComponent.h"
#include "Components/BoxComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Core/UCClasses.h"
#include "Engine/OverlapResult.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Kismet/GameplayStatics.h"
#include "Net/UnrealNetwork.h"
#include "UObject/ConstructorHelpers.h"
#include "World/UCTraversalWorld.h"
#define LOCTEXT_NAMESPACE "UCVehicle"
static constexpr float DriveStep = 1.f / 60.f, Clearance = 35.f;

UCRules::FVehicleInput FUCDriveMove::Unpack() const { return {FMath::Max(-1.f, Throttle / 127.f), FMath::Max(-1.f, Steer / 127.f), bHandbrake, DriveStep, Seq}; }

AUCVehicle::AUCVehicle()
{
	bReplicates = true; SetReplicateMovement(false); SetNetUpdateFrequency(30.f); SetNetCullDistanceSquared(FMath::Square(25000.f));
	PrimaryActorTick.bCanEverTick = true; AutoPossessAI = EAutoPossessAI::Disabled;
	Box = CreateDefaultSubobject<UBoxComponent>(TEXT("Box")); SetRootComponent(Box); Box->SetCollisionProfileName(TEXT("BlockAllDynamic")); Box->SetCollisionObjectType(ECC_Vehicle); Box->SetCollisionResponseToChannel(ECC_Camera, ECR_Ignore); Box->CanCharacterStepUpOn = ECB_Yes;
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cube(TEXT("/Engine/BasicShapes/Cube.Cube"));
	for (const auto& [Ptr, Name] : {TPair<TObjectPtr<UStaticMeshComponent>*, const TCHAR*>(&Body, TEXT("Body")), TPair<TObjectPtr<UStaticMeshComponent>*, const TCHAR*>(&Cabin, TEXT("Cabin"))}) { *Ptr = CreateDefaultSubobject<UStaticMeshComponent>(Name); (*Ptr)->SetupAttachment(Box); (*Ptr)->SetStaticMesh(Cube.Object); (*Ptr)->SetCollisionEnabled(ECollisionEnabled::NoCollision); }
}
void AUCVehicle::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME_CONDITION(AUCVehicle, Kind, COND_InitialOnly); DOREPLIFETIME(AUCVehicle, Health); DOREPLIFETIME(AUCVehicle, Seats); DOREPLIFETIME(AUCVehicle, Net); }
void AUCVehicle::BeginPlay()
{
	Super::BeginPlay();
	const UCRules::FVehicleTuning& T = Tuning();
	Box->SetBoxExtent(FVector(T.HalfL, T.HalfW, T.HalfH - Clearance / 2)); Body->SetRelativeScale3D(FVector(T.HalfL / 50, T.HalfW / 50, .6)); Cabin->SetRelativeLocation(FVector(-T.HalfL * .15, 0, 55)); Cabin->SetRelativeScale3D(FVector(T.HalfL / 95, T.HalfW / 58, .5)); Cabin->SetVisibility(Kind < 2);
	const FVector At = GetActorLocation(); State.X = At.X; State.Y = At.Y; State.Yaw = GetActorRotation().Yaw; PosZ = At.Z;
	if (HasAuthority()) { Health = T.Health; Seats.SetNum(T.Seats); Publish(); }
	else if (!Net.At.IsZero()) OnRep_Net();
	if (GetNetMode() != NM_DedicatedServer) if (const UUCFeedbackSet* S = UCCue::Set()) if (const FUCCue* C = S->Cues.Find(TEXT("Engine_Loop")); C && C->Sound) { Engine = UGameplayStatics::SpawnSoundAttached(C->Sound, Box, NAME_None, FVector::ZeroVector, EAttachLocation::KeepRelativeOffset, false, 0.f); if (Engine) Engine->bAutoDestroy = false; }
}
void AUCVehicle::EndPlay(const EEndPlayReason::Type Reason) { if (Reason == EEndPlayReason::Destroyed) UCCue::Play(this, TEXT("Explosion_Vehicle"), GetActorLocation()); Super::EndPlay(Reason); }

double AUCVehicle::SurfaceUnder(const FVector& At, bool& bHit, FVector* N) const
{
	bHit = false;
	const UUCTraversalWorld* W = UUCTraversalWorld::Get(this);
	if (Tuning().bBoat) { const UCRules::FWaterHit H = W ? W->Query(At) : UCRules::FWaterHit(); if (H.bInside) { bHit = true; return H.Surface - 20.0; } }
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCWheel), false, this); for (const TObjectPtr<AUCCharacter>& C : Seats) if (C) Q.AddIgnoredActor(C);
	FHitResult R; FCollisionObjectQueryParams Ground; Ground.AddObjectTypesToQuery(ECC_WorldStatic); Ground.AddObjectTypesToQuery(ECC_WorldDynamic);
	if (!GetWorld()->LineTraceSingleByObjectType(R, At + FVector(0, 0, 60), At - FVector(0, 0, 3000), Ground, Q)) return -1e9;
	bHit = true; if (N) *N = R.ImpactNormal; return R.ImpactPoint.Z;
}
void AUCVehicle::Move(UCRules::FVehicleState& S, double& Z, const UCRules::FVehicleInput& In, bool bReplay)
{
	const UCRules::FVehicleTuning& T = Tuning(); const UCRules::FVehicleState Was = S; const double Up = T.HalfH - Clearance / 2 + Clearance;
	bool bHit = false; FVector Normal = FVector::UpVector; const double Ground = SurfaceUnder(FVector(S.X, S.Y, Z), bHit, &Normal) + Up; const bool bNear = bHit && Z - Ground < 25.0;
	const UUCTraversalWorld* W = UUCTraversalWorld::Get(this); const double Wet = W ? W->DepthAt(FVector(S.X, S.Y, Z - Up)) : -1.0;
	float Scale = UCRules::EngineScale(Health, T.Health);
	if (T.bBoat) Scale *= Wet > 0.0 ? 1.f : 0.05f; else if (Wet > 90.0) Scale = 0.f; else if (Wet > 30.0) Scale *= 0.45f;
	UCRules::StepVehicle(T, S, In, Scale, bNear);
	if (bNear && !T.bBoat && Normal.Z < 0.98) { S.VX += Normal.X * 980.0 * In.Dt * 0.6; S.VY += Normal.Y * 980.0 * In.Dt * 0.6; if (Normal.Z < 0.64) { S.VX *= 0.96; S.VY *= 0.96; } }   // hills; too steep to climb above 50 degrees
	// Height: follows the ground, falls when there is none.
	double Goal = Z; if (bNear) { Goal = FMath::FInterpTo(Z, Ground, In.Dt, 14.f); if (!bReplay) FallSpeed = 0.f; } else { const float Fall = bReplay ? FallSpeed : (FallSpeed = FMath::Max(FallSpeed - 980.f * In.Dt, -4000.f)); Goal = Z + Fall * In.Dt; if (bHit) Goal = FMath::Max(Goal, Ground); }
	if (!bReplay) bGrounded = bNear;
	const FVector From(Was.X, Was.Y, Z), To(S.X, S.Y, Goal);
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCDrive), false, this); for (const TObjectPtr<AUCCharacter>& C : Seats) if (C) Q.AddIgnoredActor(C);
	FCollisionObjectQueryParams Solid; for (const ECollisionChannel C : {ECC_WorldStatic, ECC_WorldDynamic, ECC_Vehicle}) Solid.AddObjectTypesToQuery(C);
	FHitResult H; const FQuat Rot = FRotator(0, S.Yaw, 0).Quaternion(); const FCollisionShape Shape = FCollisionShape::MakeBox(Box->GetUnscaledBoxExtent());
	Z = Goal;
	if (!GetWorld()->SweepSingleByObjectType(H, From + FVector(0, 0, 2), To + FVector(0, 0, 2), Rot, Solid, Shape, Q)) return;
	if (H.bStartPenetrating) { S = Was; S.VX *= -0.2; S.VY *= -0.2; const FVector Out = H.ImpactNormal * FMath::Min(H.PenetrationDepth + 1.f, 20.f); S.X += Out.X; S.Y += Out.Y; return; }
	if (H.ImpactNormal.Z > 0.6) return;   // ground, handled above
	const FVector N = H.ImpactNormal.GetSafeNormal2D(); const double Into = -(S.VX * N.X + S.VY * N.Y); const FVector Stop = From + (To - From) * FMath::Max(0.0, H.Time - 0.02) + N * 1.0;
	S.X = Stop.X; S.Y = Stop.Y; if (Into <= 0.0) return;
	S.VX += N.X * Into * 1.15; S.VY += N.Y * Into * 1.15;
	if (bReplay || !HasAuthority() || GetWorld()->GetTimeSeconds() < NextRam) return;
	if (const float D = UCRules::RamDamage(Into); D > 0.f) { NextRam = GetWorld()->GetTimeSeconds() + 0.3; if (AActor* A = H.GetActor()) UGameplayStatics::ApplyPointDamage(A, D, -N, H, LastDriver.Get(), this, UDamageType::StaticClass()); UGameplayStatics::ApplyDamage(this, UCRules::RamSelfDamage(Into), nullptr, this, UDamageType::StaticClass()); }
}
void AUCVehicle::Tick(float Dt)
{
	Super::Tick(Dt);
	AUCCharacter* Driver = Seats.IsValidIndex(0) ? Seats[0].Get() : nullptr;
	const bool bLocal = Driver && Driver->IsLocallyControlled(); const double Now = GetWorld()->GetTimeSeconds();
	if (bLocal || (HasAuthority() && (!Driver || Now - LastMove > 0.3)))
	{
		// Local driver, or nobody (or nobody reachable) at the wheel: the server rolls it to a stop.
		Pending = FMath::Min(Pending + Dt, 0.2f);
		for (; Pending >= DriveStep; Pending -= DriveStep)
		{
			FUCDriveMove M; M.Seq = ++Seq; if (bLocal) { M.Throttle = FMath::RoundToInt(FMath::Clamp(Throttle, -1.f, 1.f) * 127); M.Steer = FMath::RoundToInt(FMath::Clamp(Steer, -1.f, 1.f) * 127); M.bHandbrake = bHandbrake; }
			const UCRules::FVehicleInput In = M.Unpack(); Move(State, PosZ, In, false);
			if (HasAuthority()) continue;
			Prediction.Sent(In); Recent.Add(M); if (Recent.Num() > 3) Recent.RemoveAt(0); ServerDrive(Recent);
		}
	}
	else if (!HasAuthority())
	{
		// Other players' vehicles: run on with the last speed and ease toward the server's place.
		const FVector Goal = FVector(Net.At) + FVector(Net.Velocity) * FMath::Min(0.2, Now - LastMove), At = FMath::VInterpTo(FVector(State.X, State.Y, PosZ), Goal, Dt, 12.f);
		State.X = At.X; State.Y = At.Y; PosZ = At.Z; State.Yaw = FMath::RInterpTo(FRotator(0, State.Yaw, 0), FRotator(0, Net.Yaw, 0), Dt, 12.f).Yaw;
	}
	SetActorLocationAndRotation(FVector(State.X, State.Y, PosZ), FRotator(0, State.Yaw, 0));
	if (HasAuthority()) { RunOver(); Publish(); }
	if (GetNetMode() == NM_DedicatedServer) return;
	// Looks: lean to the ground, fade corrections, engine, smoke, dust.
	const UCRules::FVehicleTuning& T = Tuning(); bool a = false, b = false, c = false, d = false; const FVector P = GetActorLocation(), F = GetActorForwardVector() * T.HalfL, R = GetActorRightVector() * T.HalfW;
	const double Zf = SurfaceUnder(P + F, a), Zb = SurfaceUnder(P - F, b), Zr = SurfaceUnder(P + R, c), Zl = SurfaceUnder(P - R, d);
	const FRotator Lean(a && b ? FMath::Clamp(FMath::RadiansToDegrees(FMath::Atan2(Zf - Zb, 2.0 * T.HalfL)), -35.0, 35.0) : 0.0, 0, c && d ? FMath::Clamp(FMath::RadiansToDegrees(FMath::Atan2(Zl - Zr, 2.0 * T.HalfW)), -30.0, 30.0) : 0.0);
	Smooth = FMath::VInterpTo(Smooth, FVector::ZeroVector, Dt, 10.f); Body->SetRelativeLocationAndRotation(GetActorTransform().InverseTransformVectorNoScale(Smooth), FMath::RInterpTo(Body->GetRelativeRotation(), Lean, Dt, 8.f));
	const double Speed = FMath::Abs(UCRules::ForwardSpeed(State));
	if (Engine) { if (Driver && !Engine->IsPlaying()) Engine->Play(); Engine->SetVolumeMultiplier(Driver ? 1.f : 0.f); Engine->SetPitchMultiplier(0.7f + 1.1f * Speed / T.MaxSpeed); if (!Driver && Engine->IsPlaying()) Engine->Stop(); }
	if (Now > NextSmoke) { NextSmoke = Now + 0.25; if (Health > 0.f && Health < T.Health * 0.3f) UCCue::Play(this, TEXT("Vehicle_Smoke"), P + F * 0.8); if (Speed > 600.0 && bGrounded) UCCue::Play(this, T.bBoat ? TEXT("Vehicle_Wake") : TEXT("Vehicle_Dust"), P - F - FVector(0, 0, T.HalfH), GetActorRotation(), Speed / T.MaxSpeed, 6000.f); }
}
void AUCVehicle::ServerDrive_Implementation(const TArray<FUCDriveMove>& Moves)
{
	if (Moves.Num() > 3 || !Seats.IsValidIndex(0) || !Seats[0] || Seats[0]->GetController() != GetOwner()) return;
	Bank.Tick(GetWorld()->GetTimeSeconds());
	for (const FUCDriveMove& M : Moves)
	{
		const UCRules::FVehicleInput In = M.Unpack();
		if (static_cast<int32>(M.Seq - Acked) <= 0 || !UCRules::IsInputValid(In) || !Bank.Spend(In.Dt)) continue;
		Move(State, PosZ, In, false); Acked = M.Seq; LastMove = GetWorld()->GetTimeSeconds();
	}
}
void AUCVehicle::Publish() { Net.At = FVector(State.X, State.Y, PosZ); Net.Velocity = GetVelocity(); Net.Yaw = State.Yaw; Net.Acked = Acked; }
void AUCVehicle::OnRep_Net()
{
	const bool bLocal = Seats.IsValidIndex(0) && Seats[0] && Seats[0]->IsLocallyControlled();
	LastMove = GetWorld()->GetTimeSeconds();
	if (!bLocal) { State.VX = Net.Velocity.X; State.VY = Net.Velocity.Y; if (FVector::DistSquared(FVector(State.X, State.Y, PosZ), Net.At) > FMath::Square(1500.0)) { State.X = Net.At.X; State.Y = Net.At.Y; PosZ = Net.At.Z; State.Yaw = Net.Yaw; } return; }
	const FVector Shown(State.X, State.Y, PosZ); double Z = Net.At.Z; FallSpeed = Net.Velocity.Z;
	State = Prediction.Replay({Net.At.X, Net.At.Y, Net.Yaw, Net.Velocity.X, Net.Velocity.Y}, Net.Acked, [&](UCRules::FVehicleState& S, const UCRules::FVehicleInput& I) { Move(S, Z, I, true); });
	PosZ = Z; Smooth += Shown - FVector(State.X, State.Y, PosZ); if (Smooth.SizeSquared() > FMath::Square(300.0)) Smooth = FVector::ZeroVector;
}
void AUCVehicle::RunOver()
{
	const double Speed = FMath::Sqrt(State.VX * State.VX + State.VY * State.VY); const float D = UCRules::RunOverDamage(Speed);
	if (D <= 0.f) return;
	const double Now = GetWorld()->GetTimeSeconds(); TArray<FOverlapResult> Hits; FCollisionQueryParams Q(SCENE_QUERY_STAT(UCRunOver), false, this); for (const TObjectPtr<AUCCharacter>& C : Seats) if (C) Q.AddIgnoredActor(C);
	GetWorld()->OverlapMultiByObjectType(Hits, GetActorLocation(), GetActorQuat(), FCollisionObjectQueryParams(ECC_Pawn), FCollisionShape::MakeBox(Box->GetUnscaledBoxExtent() + FVector(15)), Q);
	for (const FOverlapResult& O : Hits)
	{
		AUCCharacter* C = Cast<AUCCharacter>(O.GetActor()); double& Again = HitAgain.FindOrAdd(C); if (!C || Again > Now) continue;
		const FVector Way = GetVelocity().GetSafeNormal(); if (FVector::DotProduct(Way, C->GetActorLocation() - GetActorLocation()) < -50.0) continue;
		Again = Now + 1.0; if (UUCHealthComponent* H = C->FindComponentByClass<UUCHealthComponent>()) H->DescribeNextHit({Way, false, true, 0, 0.f});
		UGameplayStatics::ApplyDamage(C, D, LastDriver.Get(), this, UDamageType::StaticClass()); C->LaunchCharacter(Way * FMath::Min(Speed, 1200.0) + FVector(0, 0, 350), true, true);
	}
}
FTransform AUCVehicle::SeatTransform(int32 i) const { const UCRules::FVehicleTuning& T = Tuning(); return Kind == 2 ? FTransform(FVector(i ? -60 : 0, 0, 60)) : FTransform(FVector(i < 2 ? T.HalfL * .05 : -T.HalfL * .45, i % 2 ? T.HalfW * .45 : -T.HalfW * .45, 45)); }
bool AUCVehicle::Enter(AUCCharacter& Who, int32 Wanted)
{
	std::vector<int> S; for (const TObjectPtr<AUCCharacter>& C : Seats) S.push_back(C ? 1 : 0);
	// Enemies may not join: the first person on board decides whose vehicle it is.
	for (const TObjectPtr<AUCCharacter>& C : Seats) if (C && !AUCPlayerState::AreTeammates(C, &Who)) return false;
	const int32 i = UCRules::FindSeat(S, Wanted); if (i < 0 || bGone) return false;
	Seats[i] = &Who; Who.SetRide(this, i);
	if (i == 0) { SetOwner(Who.GetController()); LastDriver = Who.GetController(); Acked = 0; Seq = 0; Bank = UCRules::FTimeBank(); LastMove = GetWorld()->GetTimeSeconds(); }
	ForceNetUpdate(); return true;
}
void AUCVehicle::Leave(AUCCharacter& Who, bool bForced)
{
	const int32 i = Seats.IndexOfByKey(&Who); if (i == INDEX_NONE) return;
	// First free place: left, right, behind, in front, on top.
	const UCRules::FVehicleTuning& T = Tuning(); const UCapsuleComponent* Cap = Who.GetCapsuleComponent(); const FCollisionShape Shape = FCollisionShape::MakeCapsule(Cap->GetScaledCapsuleRadius(), Cap->GetScaledCapsuleHalfHeight());
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCExit), false, this); Q.AddIgnoredActor(&Who); const double S = i % 2 ? 1 : -1; const FVector Try[] = {{0, S * (T.HalfW + 60), 40}, {0, -S * (T.HalfW + 60), 40}, {-T.HalfL - 60, 0, 40}, {T.HalfL + 60, 0, 40}, {0, 0, T.HalfH + 130}};
	for (int32 k = 0; k < UE_ARRAY_COUNT(Try); ++k)
	{
		const FVector At = GetActorTransform().TransformPosition(Try[k]); const bool bWall = GetWorld()->LineTraceTestByChannel(GetActorLocation() + FVector(0, 0, 60), At, ECC_Visibility, Q);
		if (!bForced && k == UE_ARRAY_COUNT(Try) - 1 && GetWorld()->OverlapBlockingTestByProfile(At, FQuat::Identity, Cap->GetCollisionProfileName(), Shape, Q)) return;   // nowhere to go: stay inside
		if (k < UE_ARRAY_COUNT(Try) - 1 && (bWall || GetWorld()->OverlapBlockingTestByProfile(At, FQuat::Identity, Cap->GetCollisionProfileName(), Shape, Q))) continue;
		Seats[i] = nullptr; if (i == 0) SetOwner(nullptr); Who.SetRide(nullptr, 0); Who.TeleportTo(At, FRotator(0, Who.GetControlRotation().Yaw, 0), false, true); Who.LaunchCharacter(GetVelocity() * 0.6, true, false); break;
	}
	ForceNetUpdate();
}
void AUCVehicle::ChangeSeat(AUCCharacter& Who, int32 To)
{
	const int32 From = Seats.IndexOfByKey(&Who); if (From == INDEX_NONE || !Seats.IsValidIndex(To) || Seats[To]) return;
	Seats[From] = nullptr; if (From == 0) SetOwner(nullptr); Enter(Who, To);
}
void AUCVehicle::ServerInteract(APawn* User) { if (AUCCharacter* C = Cast<AUCCharacter>(User)) if (!C->GetRide()) Enter(*C); }
FText AUCVehicle::GetPrompt() const { bool bFree = false; for (const TObjectPtr<AUCCharacter>& C : Seats) bFree |= C == nullptr; return bFree && Health > 0.f ? FText::Format(LOCTEXT("Enter", "Enter {0}"), FText::FromString(UTF8_TO_TCHAR(Tuning().Name))) : FText::GetEmpty(); }
float AUCVehicle::TakeDamage(float D, const FDamageEvent&, AController* By, AActor*)
{
	if (!HasAuthority() || bGone || !(D > 0.f)) return 0.f;
	Health = FMath::Max(0.f, Health - D); if (Health > 0.f) return D;
	bGone = true; for (const TObjectPtr<AUCCharacter>& C : TArray<TObjectPtr<AUCCharacter>>(Seats)) if (C) Leave(*C, true);
	UCRules::FBlast B; B.Damage = 90.f; B.Inner = 250.f; B.Outer = 650.f; B.Structure = 3.f; UCBlast::Explode(this, GetActorLocation(), B, By, 0); Destroy();
	return D;
}
#undef LOCTEXT_NAMESPACE
