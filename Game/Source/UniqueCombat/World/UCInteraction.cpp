#include "World/UCInteraction.h"
#include "Engine/OverlapResult.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"

UUCInteractionComponent::UUCInteractionComponent() { SetIsReplicatedByDefault(true); PrimaryComponentTick.bCanEverTick = true; PrimaryComponentTick.bStartWithTickEnabled = false; }
bool UUCInteractionComponent::CanReach(const AActor* T, float Extra) const
{
	const APawn* P = Cast<APawn>(GetOwner()); const IUCInteractable* I = Cast<IUCInteractable>(T);
	if (!P || !I) return false;
	const FVector At = I->GetInteractPoint();
	if (FVector::DistSquared(P->GetActorLocation(), At) > FMath::Square(Range + Extra)) return false;
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCInteractLos), false, P);
	Q.AddIgnoredActor(T);
	return !GetWorld()->LineTraceTestByChannel(P->GetPawnViewLocation(), At, ECC_Visibility, Q);
}
AActor* UUCInteractionComponent::FindTarget() const
{
	const APawn* P = Cast<APawn>(GetOwner());
	if (!P || !GetWorld()) return nullptr;
	TArray<FOverlapResult> Hits;
	FCollisionObjectQueryParams Objects;
	for (const ECollisionChannel C : {ECC_WorldDynamic, ECC_WorldStatic, ECC_Vehicle}) Objects.AddObjectTypesToQuery(C);
	GetWorld()->OverlapMultiByObjectType(Hits, P->GetActorLocation(), FQuat::Identity, Objects, FCollisionShape::MakeSphere(Range), FCollisionQueryParams(SCENE_QUERY_STAT(UCInteract), false, P));
	const FVector Look = P->GetControlRotation().Vector();
	TSet<AActor*> Seen; AActor* Best = nullptr; float BestScore = -1e9f;
	for (const FOverlapResult& H : Hits)
	{
		AActor* A = H.GetActor(); bool bKnown = false; Seen.Add(A, &bKnown);
		const IUCInteractable* I = bKnown ? nullptr : Cast<IUCInteractable>(A);
		if (!I || I->GetPrompt().IsEmpty()) continue;
		const float Dot = FVector::DotProduct(Look, (I->GetInteractPoint() - P->GetPawnViewLocation()).GetSafeNormal());
		const float Score = Dot + I->GetPriority() * 2.f;
		if (Dot > 0.35f && Score > BestScore && CanReach(A, 0.f)) { BestScore = Score; Best = A; }
	}
	return Best;
}
void UUCInteractionComponent::TryInteract()
{
	AActor* T = FindTarget(); const IUCInteractable* I = Cast<IUCInteractable>(T);
	if (!I) return;
	if (I->GetHoldSeconds() <= 0.f) { ServerInteract(T); return; }
	Holding = T; HoldStart = GetWorld()->GetTimeSeconds(); ServerBeginHold(T); SetComponentTickEnabled(true);
}
void UUCInteractionComponent::StopInteract() { Holding = nullptr; SetComponentTickEnabled(false); }
float UUCInteractionComponent::GetHoldProgress() const { const IUCInteractable* I = Cast<IUCInteractable>(Holding.Get()); return I ? FMath::Clamp((GetWorld()->GetTimeSeconds() - HoldStart) / FMath::Max(0.1f, I->GetHoldSeconds()), 0.0, 1.0) : 0.f; }
void UUCInteractionComponent::TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn)
{
	Super::TickComponent(Dt, Tick, Fn);
	if (!Holding.IsValid() || !CanReach(Holding.Get(), 0.f)) { StopInteract(); return; }
	if (GetHoldProgress() >= 1.f) { ServerInteract(Holding.Get()); StopInteract(); }
}
void UUCInteractionComponent::ServerBeginHold_Implementation(AActor* T) { if (T && Limit.Take(GetWorld()->GetTimeSeconds()) && CanReach(T, 100.f)) Check.Begin(T->GetUniqueID(), GetWorld()->GetTimeSeconds()); }
void UUCInteractionComponent::ServerInteract_Implementation(AActor* T)
{
	APawn* P = Cast<APawn>(GetOwner());
	IUCInteractable* I = Cast<IUCInteractable>(T);
	const double Now = GetWorld()->GetTimeSeconds();
	if (!P || !I || !Limit.Take(Now) || I->GetPrompt().IsEmpty() || !CanReach(T, 100.f)) return;
	if (I->GetHoldSeconds() > 0.f && !Check.End(T->GetUniqueID(), Now, I->GetHoldSeconds())) return;
	I->ServerInteract(P);
}
