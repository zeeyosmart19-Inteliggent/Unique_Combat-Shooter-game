// UNIQUE COMBAT - Phase 10. Downed, revive and finishing in team modes. AUTHORITY: SERVER owns the state; clients get Life and ReviveProgress for the UI.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Rules/Health.h"
#include "UCDownedComponent.generated.h"
UCLASS()
class UNIQUECOMBAT_API UUCDownedComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCDownedComponent();
	UPROPERTY(Replicated, BlueprintReadOnly) uint8 Life = 0;               // UCRules::ELife
	UPROPERTY(Replicated, BlueprintReadOnly) float DownedHealth = 100.f;
	UPROPERTY(Replicated, BlueprintReadOnly) float ReviveProgress01 = 0.f;
	/** SERVER. Called by the health component instead of eliminating, when the mode has teams. Returns true when the player is now downed. */
	bool TryDown(bool bTeamMode);
	/** Client intent: hold the revive key near a downed teammate. Rate limited, range and state checked by the server. */
	UFUNCTION(Server, Unreliable) void ServerReviveHold(AActor* Target, bool bHolding);
	/** Client intent: finish a downed enemy. */
	UFUNCTION(Server, Reliable) void ServerFinish(AActor* Target);
	/** Future hook: buy-back after elimination. The game mode decides; default refuses. */
	FSimpleDelegate OnRespawnTokenOffered;
	virtual void TickComponent(float Dt, ELevelTick Type, FActorComponentTickFunction* Fn) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UCRules::FLifeState State;
	TWeakObjectPtr<AActor> Reviving; bool bHold = false;
	UCRules::FTokenBucket Limit{30, 30};
	void Eliminate();
};
