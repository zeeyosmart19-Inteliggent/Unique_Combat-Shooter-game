#include "World/UCTraversalWorld.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "UObject/ConstructorHelpers.h"

AUCLadder::AUCLadder()
{
	Rungs = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("Rungs"));
	SetRootComponent(Rungs);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cube(TEXT("/Engine/BasicShapes/Cube.Cube"));
	Rungs->SetStaticMesh(Cube.Object);
	Rungs->SetCollisionEnabled(ECollisionEnabled::NoCollision);   // the wall behind it blocks; rungs would catch the capsule
}
void AUCLadder::BeginPlay()
{
	Super::BeginPlay();
	for (float Z = 20.f; Z < Length; Z += 35.f) Rungs->AddInstance(FTransform(FRotator::ZeroRotator, FVector(0, 0, Z), FVector(.04, .5, .04)));
	for (const float Y : {-27.f, 27.f}) Rungs->AddInstance(FTransform(FRotator::ZeroRotator, FVector(0, Y, Length / 2), FVector(.05, .05, Length / 100)));
	if (UUCTraversalWorld* W = GetWorld()->GetSubsystem<UUCTraversalWorld>()) W->Ladders.AddUnique(this);
}
void AUCLadder::EndPlay(const EEndPlayReason::Type Reason)
{
	if (UUCTraversalWorld* W = GetWorld()->GetSubsystem<UUCTraversalWorld>()) W->Ladders.Remove(this);
	Super::EndPlay(Reason);
}
