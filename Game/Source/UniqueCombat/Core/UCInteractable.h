// UNIQUE COMBAT - Phase 07. Anything a player can use (doors, containers, pickups, lifts, vehicles).
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "UObject/Interface.h"
#include "UCInteractable.generated.h"
UINTERFACE(MinimalAPI, meta=(CannotImplementInterfaceInBlueprint)) class UUCInteractable : public UInterface { GENERATED_BODY() };
class UNIQUECOMBAT_API IUCInteractable
{
	GENERATED_BODY()
public:
	/** SERVER ONLY. Range, line of sight and hold time were already checked. */
	virtual void ServerInteract(APawn* User) = 0;
	/** Empty: cannot be used now. */
	virtual FText GetPrompt() const = 0;
	/** 0: a tap is enough. */
	virtual float GetHoldSeconds() const { return 0.f; }
	/** With several things in view the higher number wins before the angle does. */
	virtual int32 GetPriority() const { return 0; }
	/** The point that must be near and visible. */
	virtual FVector GetInteractPoint() const { const AActor* A = Cast<AActor>(_getUObject()); return A ? A->GetActorLocation() + FVector(0, 0, 20) : FVector::ZeroVector; }
};
