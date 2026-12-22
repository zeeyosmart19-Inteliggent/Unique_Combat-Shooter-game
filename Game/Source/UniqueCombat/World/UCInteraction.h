// UNIQUE COMBAT - Phase 07. Use prompt and hold progress (client), validated interaction (server).
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Core/UCInteractable.h"
#include "Rules/Interact.h"
#include "Rules/Net.h"
#include "UCInteraction.generated.h"
UCLASS()
class UNIQUECOMBAT_API UUCInteractionComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCInteractionComponent();
	static constexpr float Range = 300.f;
	/** Best usable actor near the view direction: priority first, then the smallest angle. */
	AActor* FindTarget() const;
	/** Use pressed and released. A tap acts at once; a hold completes by itself. */
	void TryInteract();
	void StopInteract();
	/** 0 to 1 while holding. */
	float GetHoldProgress() const;
	UFUNCTION(Server, Reliable) void ServerInteract(AActor* Target);
	UFUNCTION(Server, Reliable) void ServerBeginHold(AActor* Target);
	virtual void TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn) override;
private:
	bool CanReach(const AActor* Target, float Extra) const;
	TWeakObjectPtr<AActor> Holding;
	double HoldStart = 0.0;
	UCRules::FHoldCheck Check;
	UCRules::FTokenBucket Limit{6, 6};
};
