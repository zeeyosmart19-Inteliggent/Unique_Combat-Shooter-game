#include "Combat/UCHealthComponent.h"
#include "Character/UCActionComponent.h"
#include "Combat/UCDownedComponent.h"
#include "Core/UCClasses.h"
#include "Core/UCDamageTypes.h"
#include "Engine/World.h"
#include "GameFramework/Pawn.h"
#include "Inventory/UCInventoryComponent.h"
#include "Net/UnrealNetwork.h"
#include "TimerManager.h"

UUCHealthComponent::UUCHealthComponent() { SetIsReplicatedByDefault(true); }
void UUCHealthComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME(UUCHealthComponent, Health);
	DOREPLIFETIME(UUCHealthComponent, Shield);
	DOREPLIFETIME(UUCHealthComponent, bUsingItem);
	DOREPLIFETIME(UUCHealthComponent, bKnocked);
}
void UUCHealthComponent::BeginPlay()
{
	Super::BeginPlay();
	if (GetOwner()->HasAuthority()) GetOwner()->OnTakeAnyDamage.AddDynamic(this, &UUCHealthComponent::HandleDamage);
}
void UUCHealthComponent::HandleDamage(AActor*, float Damage, const UDamageType* Type, AController* InstigatedBy, AActor*)
{
	const FHitInfo Info = Pending; Pending = FHitInfo();
	if (!IsAlive()) return;
#if !UE_BUILD_SHIPPING
	if (bDevInvulnerable) return;
#endif
	APawn* Me = Cast<APawn>(GetOwner());
	const APawn* Attacker = InstigatedBy ? InstigatedBy->GetPawn() : nullptr;
	if (Attacker && Attacker != Me && AUCPlayerState::AreTeammates(Me, Attacker)) return;   // no friendly fire
	UCRules::FVitals V = Vitals();
	const UCRules::FDamageOutcome O = UCRules::ApplyDamage(V, Damage, Type && Type->IsA<UUCDamageType_BypassShield>());
	Health = V.Health; Shield = V.Shield; bShieldJustBroke = O.bShieldBroke;
	const bool bStorm = Type && Type->IsA<UUCDamageType_BypassShield>() && !InstigatedBy, bFall = Type && Type->IsA<UUCDamageType_BypassShield>() && InstigatedBy;
	UUCActionComponent* Act = Me ? Me->FindComponentByClass<UUCActionComponent>() : nullptr;
	const FVector Local = Me ? Me->GetActorTransform().InverseTransformVectorNoScale(Info.Direction) : FVector::ZeroVector;
	const UCRules::FHitCue Cue = {UCRules::HitSide(Local.X, Local.Y), Info.bHead, UCRules::HitStrength(Damage)};
	if (!O.bEliminated) { if (Act && !bStorm) Act->NotifyHit(Cue); OnHurt.Broadcast(); return; }
	if (bDownInsteadOfDie && !bKnocked && !bStorm && !bFall)   // team modes: the first lethal hit downs the player (Phase 10)
		if (UUCDownedComponent* D = Me ? Me->FindComponentByClass<UUCDownedComponent>() : nullptr; D && D->TryDown(true)) { CancelUse(); Health = 100.f; Shield = 0.f; OnHurt.Broadcast(); return; }
	LastHit = Info; LastCause = bStorm ? TEXT("storm") : bFall ? TEXT("fall") : Info.ItemId ? TEXT("weapon") : TEXT("other");
	CancelUse();
	if (Act) Act->Die(UCRules::DeathPose(Cue, bFall, bStorm, Info.bExplosion), Info.Direction, UCRules::DeathImpulse(Damage, Info.bExplosion));
	OnEliminated.Broadcast(Me, InstigatedBy);
}
float UUCHealthComponent::Restore(float Amount, float Cap, bool bShield)
{
	UCRules::FVitals V = Vitals();
	const float Got = bShield ? UCRules::AddShield(V, Amount, Cap) : UCRules::HealHealth(V, Amount, Cap);
	Health = V.Health; Shield = V.Shield;
	return Got;
}
void UUCHealthComponent::ServerUseActiveItem_Implementation()
{
	const UUCInventoryComponent* Inv = GetOwner()->FindComponentByClass<UUCInventoryComponent>();
	const FUCItemDef* D = Inv ? Inv->GetActiveItem() : nullptr;
	if (!UseLimit.Take(GetWorld()->GetTimeSeconds())) return;
	if (!IsAlive() || bUsingItem || !D || (D->Type != EUCItemType::Heal && D->Type != EUCItemType::Shield)) return;
	if ((D->Type == EUCItemType::Shield ? Shield : Health) >= D->RestoreCap) return;   // would be wasted
	bUsingItem = true;
	if (UUCActionComponent* Act = GetOwner()->FindComponentByClass<UUCActionComponent>()) Act->Start(D->Type == EUCItemType::Shield ? EUCAction::Shield : EUCAction::Heal, D->UseSeconds);
	GetWorld()->GetTimerManager().SetTimer(UseTimer, FTimerDelegate::CreateUObject(this, &UUCHealthComponent::FinishUse, Inv->ActiveSlot, D->Id), D->UseSeconds, false);
}
void UUCHealthComponent::FinishUse(int32 Slot, int32 ItemId)
{
	bUsingItem = false;
	UUCInventoryComponent* Inv = GetOwner()->FindComponentByClass<UUCInventoryComponent>();
	const FUCItemDef* D = UCItems::Find(ItemId);
	if (!IsAlive() || !Inv || !D || Inv->ActiveSlot != Slot || !Inv->GetActiveSlot() || Inv->GetActiveSlot()->ItemId != ItemId) return;
	if (Restore(D->Restore, D->RestoreCap, D->Type == EUCItemType::Shield) > 0.f) Inv->ConsumeOne(Slot);
}
void UUCHealthComponent::CancelUse()
{
	bUsingItem = false;
	if (GetWorld()) GetWorld()->GetTimerManager().ClearTimer(UseTimer);
}
