#include "Combat/UCDownedComponent.h"
#include "Combat/UCHealthComponent.h"
#include "Game/UCPlayerCharacter.h"
#include "GameFramework/Actor.h"
#include "Net/UnrealNetwork.h"
#include "Rules/Net.h"

UUCDownedComponent::UUCDownedComponent() { SetIsReplicatedByDefault(true); PrimaryComponentTick.bCanEverTick = true; PrimaryComponentTick.TickInterval = 0.1f; }
void UUCDownedComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME(UUCDownedComponent, Life); DOREPLIFETIME_CONDITION(UUCDownedComponent, DownedHealth, COND_SkipOwner); DOREPLIFETIME(UUCDownedComponent, ReviveProgress01);
}
bool UUCDownedComponent::TryDown(bool bTeamMode)
{
	if (!GetOwner()->HasAuthority()) return false;
	State.Life = UCRules::ELife::Alive; State.Health = 100.f;
	const UCRules::ELife Now = UCRules::OnLethal(State, bTeamMode);
	Life = static_cast<uint8>(Now); DownedHealth = State.Health;
	if (UUCHealthComponent* H = GetOwner()->FindComponentByClass<UUCHealthComponent>()) H->bKnocked = Now == UCRules::ELife::Downed;
	return Now == UCRules::ELife::Downed;
}
void UUCDownedComponent::ServerReviveHold_Implementation(AActor* Target, bool bHolding)
{
	if (!Limit.Take(GetWorld()->GetTimeSeconds())) return;
	UUCDownedComponent* Other = Target ? Target->FindComponentByClass<UUCDownedComponent>() : nullptr;
	if (!Other || Other == this) return;
	Other->Reviving = GetOwner(); Other->bHold = bHolding;   // the downed player's component runs the timer; range and life are checked there every tick
}
void UUCDownedComponent::ServerFinish_Implementation(AActor* Target)
{
	UUCDownedComponent* Other = Target ? Target->FindComponentByClass<UUCDownedComponent>() : nullptr;
	if (!Other || Other == this || !Limit.Take(GetWorld()->GetTimeSeconds(), 5.0)) return;
	if (FVector::Dist(GetOwner()->GetActorLocation(), Target->GetActorLocation()) > 250.f) return;
	if (UCRules::Finish(Other->State)) Other->Eliminate();
}
void UUCDownedComponent::Eliminate()
{
	Life = static_cast<uint8>(UCRules::ELife::Eliminated);
	if (UUCHealthComponent* H = GetOwner()->FindComponentByClass<UUCHealthComponent>()) { H->bKnocked = false; H->Health = 0.f; H->OnEliminated.Broadcast(Cast<APawn>(GetOwner()), nullptr); }
}
void UUCDownedComponent::TickComponent(float Dt, ELevelTick Type, FActorComponentTickFunction* Fn)
{
	Super::TickComponent(Dt, Type, Fn);
	if (!GetOwner()->HasAuthority() || State.Life != UCRules::ELife::Downed) return;
	UCRules::TickBleed(State, Dt);
	const AActor* Who = Reviving.Get();
	const UUCHealthComponent* WH = Who ? Who->FindComponentByClass<UUCHealthComponent>() : nullptr;
	const double Dist = Who ? FVector::Dist(Who->GetActorLocation(), GetOwner()->GetActorLocation()) : -1.0;
	const bool bUp = UCRules::TickRevive(State, Who ? static_cast<int32>(Who->GetUniqueID()) : -2, Dist, bHold, WH && WH->IsAlive() && !WH->bKnocked, Dt);
	if (!bHold) Reviving.Reset();
	if (UUCHealthComponent* H = GetOwner()->FindComponentByClass<UUCHealthComponent>()) if (H->bKnocked) H->Health = State.Health;   // bleeding shows on the normal health value
	DownedHealth = State.Health; ReviveProgress01 = static_cast<float>(State.ReviveProgress / UCRules::FDownedRules().ReviveSeconds); Life = static_cast<uint8>(State.Life);
	if (State.Life == UCRules::ELife::Eliminated) Eliminate();
	else if (bUp) if (UUCHealthComponent* H = GetOwner()->FindComponentByClass<UUCHealthComponent>()) { H->bKnocked = false; H->Health = State.Health; }
}
