#include "Combat/UCThrown.h"
#include "Audio/UCFeedback.h"
#include "Camera/UCCameraRig.h"
#include "Character/UCCharacter.h"
#include "Combat/UCBlast.h"
#include "Combat/UCHealthComponent.h"
#include "Combat/UCWeaponComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Core/UCClasses.h"
#include "Core/UCVec.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/Controller.h"
#include "GameFramework/GameStateBase.h"
#include "Inventory/UCItemRegistry.h"
#include "Kismet/GameplayStatics.h"
#include "Net/UnrealNetwork.h"
#include "UObject/ConstructorHelpers.h"
#include "Vehicles/UCVehicle.h"
using UCRules::EThrow;

AUCThrown::AUCThrown()
{
	bReplicates = true; SetNetUpdateFrequency(20.f); SetNetCullDistanceSquared(FMath::Square(20000.f)); PrimaryActorTick.bCanEverTick = true;
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh")); SetRootComponent(Mesh);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Ball(TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	Mesh->SetStaticMesh(Ball.Object); Mesh->SetRelativeScale3D(FVector(0.14f)); Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
}
void AUCThrown::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME_CONDITION(AUCThrown, Start, COND_InitialOnly); DOREPLIFETIME(AUCThrown, State); }
double AUCThrown::Clock() const { const AGameStateBase* GS = GetWorld()->GetGameState(); return GS ? GS->GetServerWorldTimeSeconds() : GetWorld()->GetTimeSeconds(); }
const FUCItemDef* AUCThrown::Def() const { return UCItems::Find(Start.Item); }
AUCThrown* AUCThrown::Launch(UWorld& World, AUCCharacter& Who, const FUCThrowStart& S, bool bInPicture)
{
	const FTransform T(FVector(S.At)); AUCThrown* A = World.SpawnActorDeferred<AUCThrown>(StaticClass(), T, &Who, &Who, ESpawnActorCollisionHandlingMethod::AlwaysSpawn);
	if (!A) return nullptr;
	A->Start = S; A->By = Who.GetController(); A->bPicture = bInPicture; if (bInPicture) A->SetReplicates(false);
	A->FinishSpawning(T); return A;
}
void AUCThrown::BeginPlay()
{
	Super::BeginPlay();
	if (HasAuthority() || bPicture) OnRep_Start();
	if (State.Stage) OnRep_State();
}
void AUCThrown::OnRep_Start()
{
	const FUCItemDef* D = Def(); if (!D) return;
	Flight = D->Throw ? D->Throw->Flight : UCRules::FFlight{980.f * D->Weapon.Gravity, 0.f, 0.f, 0.f};
	Pos = R3(Start.At); Vel = R3(Start.Velocity); FlownTo = bPicture ? Clock() : Start.Time;
	if (bPicture) SetLifeSpan(1.f);   // the real one should be here long before
	// The real one takes over from this player's own picture without a jump.
	const APawn* P = GetInstigator();
	if (HasAuthority() || bPicture || !P || !P->IsLocallyControlled()) return;
	for (TActorIterator<AUCThrown> It(GetWorld()); It; ++It) if (It->bPicture && It->Start.Shot == Start.Shot) { const FVector Shown = It->GetActorLocation(); It->Destroy(); Fly(Clock()); Shift = Shown - V3(Pos); break; }
}
void AUCThrown::Fly(double Until)
{
	if (State.Stage) return;
	const FUCItemDef* D = Def(); if (!D) return;
	const bool bBodies = !D->Throw || D->Throw->Kind == EThrow::Impulse;
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCThrown), false, this); Q.AddIgnoredActor(GetInstigator()); if (const AUCCharacter* C = Cast<AUCCharacter>(GetInstigator())) if (C->GetRide()) Q.AddIgnoredActor(C->GetRide());
	FCollisionObjectQueryParams Types; for (const ECollisionChannel C : {ECC_WorldStatic, ECC_WorldDynamic, ECC_Vehicle}) Types.AddObjectTypesToQuery(C); if (bBodies) Types.AddObjectTypesToQuery(ECC_Pawn);
	for (int32 i = 0; i < 40 && FlownTo + UCRules::FlightStep <= Until; ++i)
	{
		const UCRules::FVec3 Was = Pos; UCRules::StepFlight(Flight, Pos, Vel, UCRules::FlightStep); FlownTo += UCRules::FlightStep;
		FHitResult H; if (!GetWorld()->SweepSingleByObjectType(H, V3(Was), V3(Pos), FQuat::Identity, Types, FCollisionShape::MakeSphere(6.f), Q)) continue;
		Pos = R3(H.Location + H.ImpactNormal * 1.f);
		const bool bBounces = D->Throw && Flight.Bounce > 0.f;
		if (bBounces) { if (UCRules::BounceOff(Flight, Vel, R3(H.ImpactNormal))) { if (UCRules::Length(Vel) > 250) UCCue::Play(this, TEXT("Throw_Bounce"), H.ImpactPoint, H.ImpactNormal.Rotation(), 0.6f, 5000.f); continue; } }
		Vel = {}; if (HasAuthority() && !bPicture) HitSomething(H); else State.Stage = static_cast<uint8>(EUCThrown::Resting);   // clients wait here for the server
		return;
	}
	if (Until - FlownTo > 1.0) FlownTo = Until;   // long freeze: do not chase
}
void AUCThrown::HitSomething(const FHitResult& H)
{
	const FUCItemDef* D = Def();
	if (D->Throw) { if (D->Throw->Kind == EThrow::Impulse) Burst(); else SetStage(EUCThrown::Resting); return; }
	// Rockets burst. Bolts hurt what they touch.
	if (D->Gun == UCRules::EGunClass::Launcher) { Burst(); return; }
	if (AActor* A = H.GetActor())
	{
		const FVector Way = V3(R3(Start.Velocity)).GetSafeNormal(); const float Dist = FVector::Dist(Start.At, H.ImpactPoint); const AUCCharacter* C = Cast<AUCCharacter>(A);
		const bool bHead = C && H.ImpactPoint.Z > C->GetActorLocation().Z + C->GetSimpleCollisionHalfHeight() - 32.0;
		if (UUCHealthComponent* Hp = A->FindComponentByClass<UUCHealthComponent>()) Hp->DescribeNextHit({Way, bHead, false, D->Id, Dist});
		UGameplayStatics::ApplyPointDamage(A, UCRules::DamageAtDistance(D->Weapon, Dist, bHead) * UCRules::RarityDamage(Start.Rarity) * (C ? 1.f : D->Weapon.Structure), Way, H, By.Get(), this, UDamageType::StaticClass());
		if (C && GetInstigator()) if (UUCWeaponComponent* W = GetInstigator()->FindComponentByClass<UUCWeaponComponent>()) W->ReportHit(*C, bHead, 0.f);
	}
	SetStage(EUCThrown::Resting); SetLifeSpan(6.f);   // a bolt stays in the wall for a moment
}
void AUCThrown::SetStage(EUCThrown S) { State.Stage = static_cast<uint8>(S); State.At = V3(Pos); StageAt = GetWorld()->GetTimeSeconds(); ForceNetUpdate(); OnRep_State(); }
void AUCThrown::OnRep_State()
{
	if (!HasActorBegunPlay() || bPicture) return;
	if (!HasAuthority()) { Shift += V3(Pos) - FVector(State.At); if (Shift.SizeSquared() > FMath::Square(300.0)) Shift = FVector::ZeroVector; Pos = R3(State.At); }
	if (GetStage() == EUCThrown::Armed) { Mesh->SetCollisionEnabled(ECollisionEnabled::QueryOnly); Mesh->SetCollisionObjectType(ECC_WorldDynamic); Mesh->SetCollisionResponseToAllChannels(ECR_Ignore); Mesh->SetCollisionResponseToChannel(ECC_Visibility, ECR_Block); }   // can be shot
	if (GetStage() == EUCThrown::Armed) UCCue::Play(this, TEXT("Mine_Arm"), V3(Pos), FRotator::ZeroRotator, 1.f, 3000.f);
	if (GetStage() == EUCThrown::Burst) ShowBurst();
}
void AUCThrown::Tick(float Dt)
{
	Super::Tick(Dt);
	const double Now = Clock(); Fly(Now);
	Shift = FMath::VInterpTo(Shift, FVector::ZeroVector, Dt, 12.f); SetActorLocation(V3(Pos) + Shift);
	if (!State.Stage) { const FVector V = V3(Vel); if (Flight.Bounce > 0.f) AddActorLocalRotation(FRotator(540.f * Dt, 0, 0)); else if (!V.IsNearlyZero()) SetActorRotation(V.Rotation()); }
	if (!HasAuthority() || bPicture || GetStage() == EUCThrown::Burst) return;
	if (Pos.Z < -8000.0 || (Now - Start.Time > 12.0 && !State.Stage)) { Destroy(); return; }
	const FUCItemDef* D = Def(); if (!D || !D->Throw) return;
	switch (D->Throw->Kind)
	{
	case EThrow::Frag: case EThrow::Smoke: case EThrow::Flash: if (Now >= Start.Time + Start.Fuse) Burst(); break;
	case EThrow::Snare: case EThrow::Mine: case EThrow::Remote: if (State.Stage) Watch(); break;
	default: break;
	}
}
void AUCThrown::Watch()
{
	const UCRules::FThrowable& T = *Def()->Throw; const double Now = GetWorld()->GetTimeSeconds();
	if (GetStage() == EUCThrown::Resting) { if (Now - StageAt > T.Fuse) SetStage(EUCThrown::Armed); return; }
	if (Now < NextWatch || T.Kind == EThrow::Remote) return;
	NextWatch = Now + 0.1;
	const APawn* Mine = By.IsValid() ? By->GetPawn() : nullptr; const double Reach = T.Kind == EThrow::Mine ? 220.0 : T.Blast.Inner;
	for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It)
	{
		const UUCHealthComponent* H = It->FindComponentByClass<UUCHealthComponent>();
		if (*It == Mine || !H || !H->IsAlive() || FVector::DistSquared(It->GetActorLocation() - FVector(0, 0, 60), GetActorLocation()) > Reach * Reach || (Mine && AUCPlayerState::AreTeammates(Mine, *It)) || UCBlast::Exposure(GetWorld(), GetActorLocation() + FVector(0, 0, 10), **It, this) <= 0.f) continue;
		Burst(); return;
	}
}
void AUCThrown::Detonate() { if (HasAuthority() && Def() && Def()->Throw && Def()->Throw->Kind == EThrow::Remote && GetStage() == EUCThrown::Armed) Burst(); }
float AUCThrown::TakeDamage(float D, const FDamageEvent&, AController*, AActor*)
{
	// Mines and charges can be shot: they go off without rewarding a bad hiding place.
	if (!HasAuthority() || D < 5.f || !Def() || !Def()->Throw || (GetStage() != EUCThrown::Armed && GetStage() != EUCThrown::Resting)) return 0.f;
	Burst(); return D;
}
void AUCThrown::Burst()
{
	if (GetStage() == EUCThrown::Burst) return;
	SetStage(EUCThrown::Burst);   // first, so a chain of explosions cannot come back here
	const FUCItemDef* D = Def(); const FVector At = V3(Pos) + FVector(0, 0, 12); float Life = 2.f;
	if (!D->Throw)
	{
		UCRules::FBlast B; B.Damage = D->Weapon.Damage * UCRules::RarityDamage(Start.Rarity); B.Inner = 120.f; B.Outer = D->Weapon.Damage > 90.f ? 480.f : 340.f; B.Structure = D->Weapon.Structure; B.Self = 0.7f; B.Knock = 750.f;
		UCBlast::Explode(this, At, B, By.Get(), D->Id); SetLifeSpan(Life); return;
	}
	const UCRules::FThrowable& T = *D->Throw;
	switch (T.Kind)
	{
	case EThrow::Smoke: Life = T.Seconds; break;
	case EThrow::Flash:
		for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It)
		{
			const FVector Eye = It->GetPawnViewLocation(); FCollisionQueryParams Q(SCENE_QUERY_STAT(UCFlash), false, this); Q.AddIgnoredActor(*It);
			const bool bSeen = !GetWorld()->LineTraceTestByChannel(At, Eye, ECC_Visibility, Q);
			const float S = UCRules::FlashStrength(FVector::Dist(At, Eye), T.Blast.Outer, FVector::DotProduct((At - Eye).GetSafeNormal(), It->GetViewRotation().Vector()), bSeen);
			if (S > 0.05f) It->ClientFlash(S, T.Seconds * S);
		}
		break;
	case EThrow::Snare:
		for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It) if (It->GetController() != By.Get() && !(By.IsValid() && AUCPlayerState::AreTeammates(By->GetPawn(), *It)) && FVector::DistSquared(It->GetActorLocation() - FVector(0, 0, 60), At) < FMath::Square(T.Blast.Inner)) It->Stun(T.Seconds, 0.05f);
		UCBlast::Explode(this, At, T.Blast, By.Get(), D->Id); break;
	default: UCBlast::Explode(this, At, T.Blast, By.Get(), D->Id); break;
	}
	SetLifeSpan(Life);
}
void AUCThrown::ShowBurst()
{
	if (bShown) return;
	bShown = true; StageAt = GetWorld()->GetTimeSeconds(); Mesh->SetVisibility(false);
	const FUCItemDef* D = Def(); if (!D || GetNetMode() == NM_DedicatedServer) return;
	static const TCHAR* Cues[] = {TEXT("Explosion_Frag"), TEXT("Explosion_Impulse"), TEXT("Smoke_Cloud"), TEXT("Explosion_Flash"), TEXT("Trap_Snap"), TEXT("Explosion_Mine"), TEXT("Explosion_Charge")};
	UCCue::Play(this, D->Throw ? FName(Cues[static_cast<int32>(D->Throw->Kind)]) : FName(TEXT("Explosion_Rocket")), V3(Pos), FRotator::ZeroRotator, 1.f, 30000.f);
	const bool bBang = !D->Throw || (D->Throw->Kind != EThrow::Smoke && D->Throw->Kind != EThrow::Snare);
	if (bBang) UUCCameraRig::ShakeWorld(GetWorld(), V3(Pos), D->Throw ? D->Throw->Blast.Outer : 480.f, D->Throw && D->Throw->Kind == EThrow::Flash ? 0.3f : 0.8f);
}
bool AUCThrown::IsSmoked(const UWorld* World, const FVector& A, const FVector& B)
{
	for (TActorIterator<AUCThrown> It(const_cast<UWorld*>(World)); It; ++It)
	{
		const FUCItemDef* D = It->GetStage() == EUCThrown::Burst ? It->Def() : nullptr; if (!D || !D->Throw || D->Throw->Kind != EThrow::Smoke) continue;
		const double Age = World->GetTimeSeconds() - It->StageAt, R = D->Throw->Blast.Outer * FMath::Clamp(Age / 1.2, 0.0, 1.0) * FMath::Clamp((D->Throw->Seconds - Age) / 2.0, 0.0, 1.0);
		if (UCRules::SegmentHitsSphere(R3(A), R3(B), {UCRules::FVec3{It->Pos.X, It->Pos.Y, It->Pos.Z + 120}, R * 0.85})) return true;
	}
	return false;
}
