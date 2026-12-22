// UNIQUE COMBAT - Phase 05. Sound, effects and the glider model for falling, gliding, climbing and water.
// AUTHORITY ROLE: CLIENT-ONLY presentation, for every character on screen. It reads replicated movement and decides nothing.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "UCTraversalEffects.generated.h"
class AUCCharacter; class UAudioComponent; class UStaticMeshComponent;
UCLASS()
class UNIQUECOMBAT_API UUCTraversalEffects : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCTraversalEffects();
	/** Cue for one step: Step_<surface>, Step_Water, or Step_Wet in rain. Called by the foot notifies, or by distance while there are no clips. */
	void Footstep();
	virtual void BeginPlay() override;
	virtual void TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn) override;
private:
	void StepGlider(float Dt, bool bOpen);
	UPROPERTY(Transient) TObjectPtr<AUCCharacter> Char;
	UPROPERTY(Transient) TObjectPtr<UAudioComponent> Wind;
	/** Stand-in wing while no glider cosmetic is equipped. */
	UPROPERTY(Transient) TObjectPtr<UStaticMeshComponent> Wing;
	float Open = 0.f, Walked = 0.f, NextRipple = 0.f;
	uint8 LastMode = 0;
	bool bWasWet = false, bWasUnder = false;
};
