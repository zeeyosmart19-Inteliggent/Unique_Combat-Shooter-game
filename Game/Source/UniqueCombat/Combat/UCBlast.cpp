#include "Combat/UCBlast.h"
#include "Audio/UCFeedback.h"
#include "Combat/UCHealthComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/PrimitiveComponent.h"
#include "Engine/DamageEvents.h"
#include "Engine/OverlapResult.h"
#include "Engine/World.h"
#include "GameFramework/Character.h"
#include "GameFramework/Controller.h"
#include "Kismet/GameplayStatics.h"

float UCBlast::Exposure(const UWorld* World, const FVector& From, const AActor& Body, const AActor* Ignore)
{
	// Head, chest and feet. Half a wall gives half the protection; a whole wall all of it.
	FVector C, E; Body.GetActorBounds(true, C, E);
	if (const ACharacter* Ch = Cast<ACharacter>(&Body)) { C = Ch->GetActorLocation(); E.Z = Ch->GetSimpleCollisionHalfHeight(); }
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCBlast), false, Ignore); Q.AddIgnoredActor(&Body);
	float Open = 0.f;
	for (const double Z : {0.8, 0.1, -0.75}) if (!World->LineTraceTestByChannel(From, C + FVector(0, 0, E.Z * Z), ECC_Visibility, Q)) Open += 1.f / 3.f;
	return Open;
}
void UCBlast::Explode(AActor* Source, const FVector& At, const UCRules::FBlast& B, AController* By, int32 ItemId)
{
	UWorld* W = Source ? Source->GetWorld() : nullptr;
	if (!W || W->GetNetMode() == NM_Client) return;
	const UCRules::FVec3 From{At.X, At.Y, At.Z};
	TArray<FOverlapResult> Found; FCollisionQueryParams Q(SCENE_QUERY_STAT(UCBlastFind), false, Source);
	FCollisionObjectQueryParams Types; for (const ECollisionChannel C : {ECC_Pawn, ECC_WorldDynamic, ECC_WorldStatic, ECC_Vehicle}) Types.AddObjectTypesToQuery(C);
	W->OverlapMultiByObjectType(Found, At, FQuat::Identity, Types, FCollisionShape::MakeSphere(B.Outer), Q);
	// Work out every result first: the first hit may remove the wall that protected the second.
	struct FHurt { TWeakObjectPtr<AActor> Who; float Damage; float Open; FVector Push, Way; bool bPlayer; FHitResult Hit; };
	TArray<FHurt> Hurts; TSet<AActor*> Seen;
	for (const FOverlapResult& O : Found)
	{
		AActor* A = O.GetActor(); if (!A || !A->CanBeDamaged()) continue;
		if (ACharacter* C = Cast<ACharacter>(A))
		{
			bool bOld = false; Seen.Add(C, &bOld); if (bOld) continue;
			const float Open = Exposure(W, At, *C, Source); if (Open <= 0.f) continue;
			const FVector P = C->GetActorLocation(); const UCRules::FVec3 K = UCRules::BlastPush(B, From, {P.X, P.Y, P.Z}, Open);
			Hurts.Add({C, UCRules::BlastDamage(B, FMath::Max(0.0, FVector::Dist(At, P) - C->GetSimpleCollisionRadius()), Open, C->GetController() && C->GetController() == By), Open, FVector(K.X, K.Y, K.Z), (P - At).GetSafeNormal(), true, FHitResult()});
			continue;
		}
		// Instanced things (glass, plants) are hit piece by piece, everything else once.
		if (B.Structure <= 0.f) continue;
		const bool bPieces = O.ItemIndex != INDEX_NONE; if (!bPieces) { bool bOld = false; Seen.Add(A, &bOld); if (bOld) continue; }
		FVector P = A->GetActorLocation(); if (const UPrimitiveComponent* Comp = O.GetComponent(); Comp && !bPieces) Comp->GetClosestPointOnCollision(At, P);
		FHitResult H(A, O.GetComponent(), P, (At - P).GetSafeNormal()); H.Item = O.ItemIndex;
		Hurts.Add({A, UCRules::BlastDamage(B, bPieces ? 0.f : FVector::Dist(At, P), 1.f, false) * B.Structure, 1.f, FVector::ZeroVector, (P - At).GetSafeNormal(), false, H});
	}
	for (const FHurt& H : Hurts)
	{
		AActor* A = H.Who.Get(); if (!A) continue;
		if (!H.bPlayer) { UGameplayStatics::ApplyPointDamage(A, H.Damage, H.Way, H.Hit, By, Source, UDamageType::StaticClass()); continue; }
		if (H.Damage > 0.f) { if (UUCHealthComponent* Hp = A->FindComponentByClass<UUCHealthComponent>()) Hp->DescribeNextHit({H.Way, false, true, ItemId, static_cast<float>(FVector::Dist(At, A->GetActorLocation()))}); UGameplayStatics::ApplyDamage(A, H.Damage, By, Source, UDamageType::StaticClass()); }
		ACharacter* C = Cast<ACharacter>(A); if (C && !H.Push.IsNearlyZero() && C->GetCapsuleComponent()->IsCollisionEnabled()) C->LaunchCharacter(H.Push, true, true);
	}
}
