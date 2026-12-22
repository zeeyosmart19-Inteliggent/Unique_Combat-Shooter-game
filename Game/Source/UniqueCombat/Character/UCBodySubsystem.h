// UNIQUE COMBAT - Phase 04. CLIENT only. Ragdolls: at most 8 simulate, the oldest freezes in place, all fade after 8 seconds.
#pragma once
#include "CoreMinimal.h"
#include "Rules/Anim.h"
#include "Subsystems/WorldSubsystem.h"
#include "UCBodySubsystem.generated.h"
class ACharacter;
UCLASS()
class UNIQUECOMBAT_API UUCBodySubsystem : public UTickableWorldSubsystem
{
	GENERATED_BODY()
public:
	virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return !IsRunningDedicatedServer() && Super::ShouldCreateSubsystem(Outer); }
	/** Delay: let the elimination clip play before physics takes over. */
	void Add(ACharacter* Body, const FVector& Impulse, float Delay);
	virtual void Tick(float Dt) override;
	virtual TStatId GetStatId() const override { RETURN_QUICK_DECLARE_CYCLE_STAT(UUCBodySubsystem, STATGROUP_Tickables); }
	int32 NumSimulating() const { return static_cast<int32>(Budget.Active()); }
	static constexpr float FadeSeconds = 1.f;
private:
	struct FPending { TWeakObjectPtr<ACharacter> Body; FVector Impulse; double At; };
	struct FFading { TWeakObjectPtr<ACharacter> Body; float Left; };
	void Simulate(ACharacter& Body, const FVector& Impulse);
	static void Freeze(ACharacter& Body);
	UCRules::TRagdollBudget<TWeakObjectPtr<ACharacter>> Budget;
	/** Physics bodies that may be in water. */
	TArray<TWeakObjectPtr<ACharacter>> Loose;
	TArray<FPending> Pending;
	TArray<FFading> Fading;
};
