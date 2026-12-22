#include "World/UCShootingRange.h"
#include "Components/StaticMeshComponent.h"
#include "DrawDebugHelpers.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/GameStateBase.h"
#include "Net/UnrealNetwork.h"
#include "UObject/ConstructorHelpers.h"
AUCRangeTarget::AUCRangeTarget()
{
	Tags.Add(TEXT("UCRange")); bReplicates = true; PrimaryActorTick.bCanEverTick = true; Body = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Body")); SetRootComponent(Body);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Shape(TEXT("/Engine/BasicShapes/Cylinder.Cylinder")); Body->SetStaticMesh(Shape.Object); Body->SetRelativeScale3D(FVector(.44f, .44f, 1.76f)); Body->SetCollisionProfileName(TEXT("BlockAllDynamic"));
}
void AUCRangeTarget::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCRangeTarget, Run); DOREPLIFETIME(AUCRangeTarget, Metres); DOREPLIFETIME(AUCRangeTarget, Left); DOREPLIFETIME(AUCRangeTarget, LastTime); DOREPLIFETIME(AUCRangeTarget, LastHits); }
void AUCRangeTarget::BeginPlay() { Super::BeginPlay(); Home = GetActorLocation(); }
void AUCRangeTarget::Tick(float Dt)
{
	Super::Tick(Dt);
	const AGameStateBase* GS = GetWorld()->GetGameState(); if (Run > 0.f && GS) SetActorLocation(Home + GetActorRightVector() * FMath::Sin(GS->GetServerWorldTimeSeconds() * 650.0 / Run) * Run);   // 6.5 m/s in the middle, the same on every machine
	if (HasAuthority() && Hits > 0 && GetWorld()->GetTimeSeconds() - LastHit > 2.0) { Left = 200.f; Hits = 0; }
#if ENABLE_DRAW_DEBUG
	if (GetNetMode() != NM_DedicatedServer) DrawDebugString(GetWorld(), FVector(0, 0, 130), FString::Printf(TEXT("%d m   %.0f left\nlast: %.2f s, %d hits"), Metres, Left, LastTime, LastHits), this, FColor::White, 0.f);
#endif
}
float AUCRangeTarget::TakeDamage(float D, const FDamageEvent&, AController*, AActor*)
{
	if (!HasAuthority() || !(D > 0.f)) return 0.f;
	LastHit = GetWorld()->GetTimeSeconds(); if (Hits++ == 0) First = LastHit; Left -= D;
	if (Left <= 0.f) { LastTime = static_cast<float>(LastHit - First); LastHits = Hits; Left = 200.f; Hits = 0; }
	return D;
}
int32 AUCRangeTarget::Build(UWorld& World, const FTransform& From)
{
	for (TActorIterator<AUCRangeTarget> It(&World); It; ++It) It->Destroy();
	int32 N = 0; const FRotator Yaw(0, From.Rotator().Yaw, 0); const FTransform Base(Yaw, From.GetLocation());
	const auto Put = [&](int32 M, double Side, float InRun)
	{
		FVector At = Base.TransformPosition(FVector(M * 100.0, Side, 0)); FHitResult H; if (World.LineTraceSingleByChannel(H, At + FVector(0, 0, 3000), At - FVector(0, 0, 6000), ECC_WorldStatic)) At.Z = H.ImpactPoint.Z + 88.0;
		const FTransform T(Yaw, At); if (AUCRangeTarget* A = World.SpawnActorDeferred<AUCRangeTarget>(StaticClass(), T, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn)) { A->Metres = M; A->Run = InRun; A->FinishSpawning(T); ++N; }
	};
	const int32 Far[] = {10, 25, 50, 100, 200}; for (int32 i = 0; i < 5; ++i) Put(Far[i], (i - 2) * 250.0, 0.f);
	Put(30, 0, 700.f); return N;
}
