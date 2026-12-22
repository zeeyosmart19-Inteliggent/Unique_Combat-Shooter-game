#include "Character/UCBodySubsystem.h"
#include "Animation/AnimInstance.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "World/UCTraversalWorld.h"

void UUCBodySubsystem::Add(ACharacter* Body, const FVector& Impulse, float Delay)
{
	if (!Body) return;
	USkeletalMeshComponent* Mesh = Body->GetMesh();
	if (UAnimInstance* Anim = Mesh ? Mesh->GetAnimInstance() : nullptr) Anim->SavePoseSnapshot(TEXT("Elimination"));   // for the kill camera and spectators
	if (Mesh && Mesh->GetNumLODs() > 2) Mesh->SetForcedLOD(3);   // counts from 1: LOD 2
	TWeakObjectPtr<ACharacter> Oldest;
	if (Budget.Add(Body, GetWorld()->GetTimeSeconds(), Oldest) && Oldest.IsValid()) { Freeze(*Oldest); Pending.RemoveAll([&](const FPending& P) { return P.Body == Oldest; }); }
	if (Delay > 0.f) Pending.Add({Body, Impulse, GetWorld()->GetTimeSeconds() + Delay}); else Simulate(*Body, Impulse);
}
void UUCBodySubsystem::Simulate(ACharacter& Body, const FVector& Impulse)
{
	USkeletalMeshComponent* Mesh = Body.GetMesh();
	if (!Mesh || !Mesh->GetSkeletalMeshAsset() || !Mesh->GetPhysicsAsset()) return;   // no physics asset yet: the body keeps its last pose
	Mesh->SetCollisionProfileName(TEXT("Ragdoll"));
	Mesh->SetCollisionResponseToChannel(ECC_Pawn, ECR_Ignore);
	Mesh->SetCollisionResponseToChannel(ECC_Visibility, ECR_Ignore);
	Mesh->SetAllBodiesSimulatePhysics(true);
	Mesh->SetAllPhysicsLinearVelocity(Body.GetVelocity().GetClampedToMaxSize(1200.f));
	Mesh->AddImpulse(Impulse, TEXT("spine_03")); Loose.AddUnique(&Body);
}
void UUCBodySubsystem::Freeze(ACharacter& Body)
{
	USkeletalMeshComponent* Mesh = Body.GetMesh();
	if (!Mesh) return;
	Mesh->bNoSkeletonUpdate = true;   // first, so turning physics off does not snap back to the animation
	Mesh->SetAllBodiesSimulatePhysics(false);
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Mesh->SetComponentTickEnabled(false);
}
void UUCBodySubsystem::Tick(float Dt)
{
	Super::Tick(Dt);
	const double Now = GetWorld()->GetTimeSeconds();
	for (int32 i = Pending.Num() - 1; i >= 0; --i) if (Now >= Pending[i].At) { if (ACharacter* B = Pending[i].Body.Get()) Simulate(*B, Pending[i].Impulse); Pending.RemoveAt(i); }
	// Bodies float: the chest is pushed up and everything is slowed, so they drift just under the surface.
	for (int32 i = Loose.Num() - 1; i >= 0; --i)
	{
		ACharacter* B = Loose[i].Get(); USkeletalMeshComponent* M = B ? B->GetMesh() : nullptr; if (!M || !M->IsSimulatingPhysics(TEXT("spine_03"))) { Loose.RemoveAt(i); continue; }
		const FVector At = M->GetBoneLocation(TEXT("spine_03")); const UUCTraversalWorld* W = GetWorld()->GetSubsystem<UUCTraversalWorld>(); const UCRules::FWaterHit Hit = W ? W->Query(At) : UCRules::FWaterHit(); if (!Hit.bInside) continue;
		const FVector V = M->GetPhysicsLinearVelocity(TEXT("spine_03")); const double Deep = FMath::Clamp((Hit.Surface - At.Z) / 40.0, 0.0, 1.0);
		M->AddForce(FVector(Hit.Flow.X - V.X, Hit.Flow.Y - V.Y, -V.Z * 2.0) * 2.0 + FVector(0, 0, 2600.0 * Deep), TEXT("spine_03"), true);
	}
	TWeakObjectPtr<ACharacter> Done;
	while (Budget.PopExpired(Now, Done)) if (ACharacter* B = Done.Get()) { Freeze(*B); Fading.Add({B, FadeSeconds}); }
	for (int32 i = Fading.Num() - 1; i >= 0; --i)
	{
		FFading& F = Fading[i]; F.Left -= Dt;
		ACharacter* B = F.Body.Get();
		if (B && F.Left > 0.f) { TInlineComponentArray<UMeshComponent*> Parts(B); for (UMeshComponent* P : Parts) P->SetScalarParameterValueOnMaterials(TEXT("DitherFade"), F.Left / FadeSeconds); continue; }
		if (B) B->Destroy();
		Fading.RemoveAt(i);
	}
}
