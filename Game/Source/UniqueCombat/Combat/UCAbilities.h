// UNIQUE COMBAT - Phase 10. Gameplay Ability System layer: attributes, the damage execution and the tag taxonomy.
// AUTHORITY ROLE: SERVER applies effects. The ability system lives on the PlayerState (Mixed replication) so it survives pawn death and respawn.
// The numbers come from UCRules::Execute (Rules/Health.h), which has 30+ table tests that run without Unreal.
#pragma once
#include "CoreMinimal.h"
#include "AbilitySystemComponent.h"
#include "AttributeSet.h"
#include "GameplayEffectExecutionCalculation.h"
#include "GameplayTagContainer.h"
#include "Rules/Health.h"
#include "UCAbilities.generated.h"
#define UC_ATTR(Class, Name) GAMEPLAYATTRIBUTE_PROPERTY_GETTER(Class, Name) GAMEPLAYATTRIBUTE_VALUE_GETTER(Name) GAMEPLAYATTRIBUTE_VALUE_SETTER(Name) GAMEPLAYATTRIBUTE_VALUE_INITTER(Name)
/** Health, MaxHealth, Shield, MaxShield and the meta attribute IncomingDamage (never replicated, consumed by the execution). */
UCLASS()
class UNIQUECOMBAT_API UUCAttributeSet : public UAttributeSet
{
	GENERATED_BODY()
public:
	UPROPERTY(ReplicatedUsing = OnRep_Health) FGameplayAttributeData Health;
	UPROPERTY(ReplicatedUsing = OnRep_MaxHealth) FGameplayAttributeData MaxHealth;
	UPROPERTY(ReplicatedUsing = OnRep_Shield) FGameplayAttributeData Shield;
	UPROPERTY(ReplicatedUsing = OnRep_MaxShield) FGameplayAttributeData MaxShield;
	UPROPERTY() FGameplayAttributeData IncomingDamage;
	UC_ATTR(UUCAttributeSet, Health) UC_ATTR(UUCAttributeSet, MaxHealth) UC_ATTR(UUCAttributeSet, Shield) UC_ATTR(UUCAttributeSet, MaxShield) UC_ATTR(UUCAttributeSet, IncomingDamage)
	UUCAttributeSet() { Health.SetBaseValue(100.f); MaxHealth.SetBaseValue(100.f); Shield.SetBaseValue(0.f); MaxShield.SetBaseValue(100.f); }
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
	virtual void PreAttributeChange(const FGameplayAttribute& Attribute, float& NewValue) override;
	UFUNCTION() void OnRep_Health(const FGameplayAttributeData& Old) { GAMEPLAYATTRIBUTE_REPNOTIFY(UUCAttributeSet, Health, Old); }
	UFUNCTION() void OnRep_MaxHealth(const FGameplayAttributeData& Old) { GAMEPLAYATTRIBUTE_REPNOTIFY(UUCAttributeSet, MaxHealth, Old); }
	UFUNCTION() void OnRep_Shield(const FGameplayAttributeData& Old) { GAMEPLAYATTRIBUTE_REPNOTIFY(UUCAttributeSet, Shield, Old); }
	UFUNCTION() void OnRep_MaxShield(const FGameplayAttributeData& Old) { GAMEPLAYATTRIBUTE_REPNOTIFY(UUCAttributeSet, MaxShield, Old); }
};
/** Execution for the "Damage" gameplay effect. Reads SetByCaller magnitudes: Damage.Base, Damage.Kind, Damage.Region, Damage.Distance, Damage.Rarity; writes Shield and Health. */
UCLASS()
class UNIQUECOMBAT_API UUCDamageExecution : public UGameplayEffectExecutionCalculation
{
	GENERATED_BODY()
public:
	UUCDamageExecution();
	virtual void Execute_Implementation(const FGameplayEffectCustomExecutionParameters& Params, FGameplayEffectCustomExecutionOutput& Out) const override;
};
/** Native gameplay tags, registered once. Names are the contract with Docs/design/gameplay_tags.md. */
struct UNIQUECOMBAT_API FUCTags
{
	static const FUCTags& Get();
	FGameplayTag Invulnerable, SpawnProtected, Downed, UsingItem, Eliminated;
	FGameplayTag DamageBase, DamageKind, DamageRegion, DamageDistance, DamageRarity, DamageBypassShield;
private:
	FUCTags();
};
