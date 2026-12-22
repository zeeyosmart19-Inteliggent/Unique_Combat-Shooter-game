// UNIQUE COMBAT - Phase 05. Spring arm that shortens before it reaches a wall and never passes one.
// AUTHORITY ROLE: CLIENT-ONLY presentation.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SpringArmComponent.h"
#include "UCSpringArm.generated.h"
UCLASS(ClassGroup=(UC), meta=(BlueprintSpawnableComponent))
class UNIQUECOMBAT_API UUCSpringArm : public USpringArmComponent
{
	GENERATED_BODY()
public:
	/** A wide second probe. It starts shortening the arm this far (cm) before the thin probe would hit. */
	UPROPERTY(EditAnywhere, Category="Camera") float SoftProbeSize = 34.f;
	/** Current fraction of the wanted arm, 0 to 1. */
	float GetArmFraction() const { return Fraction; }
	/** Forget the old length: teleports, respawns. */
	void Snap() { Current = -1.f; }
protected:
	virtual FVector BlendLocations(const FVector& Desired, const FVector& TraceHit, bool bHitSomething, float Dt) override;
private:
	float Current = -1.f, Fraction = 1.f;
};
