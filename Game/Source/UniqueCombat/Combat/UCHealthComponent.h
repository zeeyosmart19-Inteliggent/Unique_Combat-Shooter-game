// UNIQUE COMBAT - Phase 10. SERVER owns vitals. All damage arrives through AActor::TakeDamage.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Rules/Damage.h"
#include "Rules/Net.h"
#include "UCHealthComponent.generated.h"
class AController;
DECLARE_MULTICAST_DELEGATE_TwoParams(FUCOnEliminated, APawn* /*Victim*/, AController* /*Killer, may be null*/);
UCLASS()
class UNIQUECOMBAT_API UUCHealthComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCHealthComponent();
	UPROPERTY(Replicated, BlueprintReadOnly) float Health = 100.f;
	UPROPERTY(Replicated, BlueprintReadOnly) float Shield = 0.f;
	/** Set by a future knock-down rule (Phase 10). Animation already follows it; nothing sets it yet. */
	UPROPERTY(Replicated, BlueprintReadOnly) bool bKnocked = false;
	/** SERVER. Set by the game mode in team modes: the first lethal hit downs the player instead of eliminating. */
	bool bDownInsteadOfDie = false;
	/** Developer command uc.god. Ignored in Shipping. */
	bool bDevInvulnerable = false;
	FUCOnEliminated OnEliminated;
	/** SERVER. After every hit that did not eliminate. */
	FSimpleMulticastDelegate OnHurt;
	/** SERVER. The last hit took the rest of the shield. */
	bool bShieldJustBroke = false;
	/** SERVER. What the next damage call is about, for reactions, the elimination pose and statistics. Cleared after use. */
	struct FHitInfo { FVector Direction = FVector::ZeroVector; bool bHead = false, bExplosion = false; int32 ItemId = 0; float Distance = 0.f; };
	void DescribeNextHit(const FHitInfo& In) { Pending = In; }
	/** The hit that eliminated this player. */
	FHitInfo LastHit;
	FName LastCause;
	bool IsAlive() const { return Health > 0.f; }
	/** SERVER. Returns the amount restored. */
	float Restore(float Amount, float Cap, bool bShield);

	/** Consumables: the server times the use and checks the same item is still held. */
	UFUNCTION(Server, Reliable) void ServerUseActiveItem();
	UCRules::FTokenBucket UseLimit{3, 1};
	UPROPERTY(Replicated, BlueprintReadOnly) bool bUsingItem = false;
	void CancelUse();
	virtual void BeginPlay() override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UFUNCTION() void HandleDamage(AActor* Damaged, float Damage, const UDamageType* Type, AController* InstigatedBy, AActor* Causer);
	void FinishUse(int32 Slot, int32 ItemId);
	UCRules::FVitals Vitals() const { UCRules::FVitals V; V.Health = Health; V.Shield = Shield; return V; }
	FHitInfo Pending;
	FTimerHandle UseTimer;
};
