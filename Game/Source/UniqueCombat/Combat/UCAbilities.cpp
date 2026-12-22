#include "Combat/UCAbilities.h"
#include "GameplayTagsManager.h"
#include "Net/UnrealNetwork.h"

const FUCTags& FUCTags::Get() { static const FUCTags T; return T; }
FUCTags::FUCTags()
{
	UGameplayTagsManager& M = UGameplayTagsManager::Get();
	const auto Add = [&M](const TCHAR* Name, const TCHAR* Comment) { return M.AddNativeGameplayTag(Name, Comment); };
	Invulnerable = Add(TEXT("UC.State.Invulnerable"), TEXT("Takes no damage")); SpawnProtected = Add(TEXT("UC.State.SpawnProtected"), TEXT("Short protection after landing"));
	Downed = Add(TEXT("UC.State.Downed"), TEXT("Waiting for a revive")); UsingItem = Add(TEXT("UC.State.UsingItem"), TEXT("Consumable in progress")); Eliminated = Add(TEXT("UC.State.Eliminated"), TEXT("Out of the match"));
	DamageBase = Add(TEXT("UC.Data.Damage.Base"), TEXT("SetByCaller")); DamageKind = Add(TEXT("UC.Data.Damage.Kind"), TEXT("SetByCaller, EDamageKind")); DamageRegion = Add(TEXT("UC.Data.Damage.Region"), TEXT("SetByCaller, EBodyRegion"));
	DamageDistance = Add(TEXT("UC.Data.Damage.Distance"), TEXT("SetByCaller, cm")); DamageRarity = Add(TEXT("UC.Data.Damage.Rarity"), TEXT("SetByCaller")); DamageBypassShield = Add(TEXT("UC.Data.Damage.BypassShield"), TEXT("SetByCaller, 0 or 1"));
}
void UUCAttributeSet::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME_CONDITION_NOTIFY(UUCAttributeSet, Health, COND_None, REPNOTIFY_Always); DOREPLIFETIME_CONDITION_NOTIFY(UUCAttributeSet, MaxHealth, COND_None, REPNOTIFY_Always);
	DOREPLIFETIME_CONDITION_NOTIFY(UUCAttributeSet, Shield, COND_None, REPNOTIFY_Always); DOREPLIFETIME_CONDITION_NOTIFY(UUCAttributeSet, MaxShield, COND_None, REPNOTIFY_Always);
}
void UUCAttributeSet::PreAttributeChange(const FGameplayAttribute& Attribute, float& NewValue)
{
	if (Attribute == GetHealthAttribute()) NewValue = FMath::Clamp(NewValue, 0.f, GetMaxHealth());
	else if (Attribute == GetShieldAttribute()) NewValue = FMath::Clamp(NewValue, 0.f, GetMaxShield());
}
namespace
{
	struct FUCCaptures
	{
		FGameplayEffectAttributeCaptureDefinition Health, Shield, MaxHealth, MaxShield;
		FUCCaptures()
		{
			Health = FGameplayEffectAttributeCaptureDefinition(UUCAttributeSet::GetHealthAttribute(), EGameplayEffectAttributeCaptureSource::Target, false);
			Shield = FGameplayEffectAttributeCaptureDefinition(UUCAttributeSet::GetShieldAttribute(), EGameplayEffectAttributeCaptureSource::Target, false);
			MaxHealth = FGameplayEffectAttributeCaptureDefinition(UUCAttributeSet::GetMaxHealthAttribute(), EGameplayEffectAttributeCaptureSource::Target, false);
			MaxShield = FGameplayEffectAttributeCaptureDefinition(UUCAttributeSet::GetMaxShieldAttribute(), EGameplayEffectAttributeCaptureSource::Target, false);
		}
	};
	const FUCCaptures& Captures() { static const FUCCaptures C; return C; }
}
UUCDamageExecution::UUCDamageExecution()
{
	RelevantAttributesToCapture.Add(Captures().Health); RelevantAttributesToCapture.Add(Captures().Shield); RelevantAttributesToCapture.Add(Captures().MaxHealth); RelevantAttributesToCapture.Add(Captures().MaxShield);
}
void UUCDamageExecution::Execute_Implementation(const FGameplayEffectCustomExecutionParameters& Params, FGameplayEffectCustomExecutionOutput& Out) const
{
	const FGameplayEffectSpec& Spec = Params.GetOwningSpec(); const FUCTags& T = FUCTags::Get();
	FAggregatorEvaluateParameters Eval; Eval.SourceTags = Spec.CapturedSourceTags.GetAggregatedTags(); Eval.TargetTags = Spec.CapturedTargetTags.GetAggregatedTags();
	UCRules::FExecutionInput In;
	Params.AttemptCalculateCapturedAttributeMagnitude(Captures().Health, Eval, In.Health); Params.AttemptCalculateCapturedAttributeMagnitude(Captures().Shield, Eval, In.Shield);
	Params.AttemptCalculateCapturedAttributeMagnitude(Captures().MaxHealth, Eval, In.MaxHealth); Params.AttemptCalculateCapturedAttributeMagnitude(Captures().MaxShield, Eval, In.MaxShield);
	In.Base = Spec.GetSetByCallerMagnitude(T.DamageBase, false, 0.f);
	In.Kind = static_cast<UCRules::EDamageKind>(FMath::Clamp(static_cast<int32>(Spec.GetSetByCallerMagnitude(T.DamageKind, false, 0.f)), 0, static_cast<int32>(UCRules::EDamageKind::Count) - 1));
	In.Region = static_cast<UCRules::EBodyRegion>(FMath::Clamp(static_cast<int32>(Spec.GetSetByCallerMagnitude(T.DamageRegion, false, 1.f)), 0, 2));
	In.DistanceCm = Spec.GetSetByCallerMagnitude(T.DamageDistance, false, 0.f);
	In.Rarity = static_cast<UCRules::ERarity>(FMath::Clamp(static_cast<int32>(Spec.GetSetByCallerMagnitude(T.DamageRarity, false, 0.f)), 0, 4));
	In.bBypassShield = Spec.GetSetByCallerMagnitude(T.DamageBypassShield, false, 0.f) > 0.5f;
	if (Eval.TargetTags && Eval.TargetTags->HasTag(T.Invulnerable)) In.TargetTags |= UCRules::TagInvulnerable;
	if (Eval.TargetTags && Eval.TargetTags->HasTag(T.SpawnProtected)) In.TargetTags |= UCRules::TagSpawnProtected;
	if (Eval.TargetTags && Eval.TargetTags->HasTag(T.Eliminated)) In.TargetTags |= UCRules::TagEliminated;
	const UCRules::FHitReport R = UCRules::Execute(In);
	if (R.bBlocked) return;
	Out.AddOutputModifier(FGameplayModifierEvaluatedData(UUCAttributeSet::GetShieldAttribute(), EGameplayModOp::Override, R.NewShield));
	Out.AddOutputModifier(FGameplayModifierEvaluatedData(UUCAttributeSet::GetHealthAttribute(), EGameplayModOp::Override, R.NewHealth));
}
