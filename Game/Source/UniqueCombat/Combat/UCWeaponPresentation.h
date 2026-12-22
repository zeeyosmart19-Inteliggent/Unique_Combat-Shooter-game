// UNIQUE COMBAT - Phase 08. How weapons look and sound.
// AUTHORITY ROLE: CLIENT-ONLY presentation. Dedicated servers do nothing here. A missing asset never changes a shot.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/DataAsset.h"
#include "Rules/LagComp.h"
#include "Rules/Weapon.h"
#include "UCWeaponPresentation.generated.h"
class UNiagaraSystem; class USoundBase; class UMaterialInterface; class AUCCharacter; struct FUCWeaponEvent; struct FUCItemDef;
/** Everything artists set for one weapon. The mesh and the character clips are in UUCAnimationSet. */
USTRUCT(BlueprintType)
struct FUCWeaponLook
{
	GENERATED_BODY()
	UPROPERTY(EditAnywhere) TObjectPtr<UNiagaraSystem> Muzzle;
	/** Reads the user parameters "Start" and "End". */
	UPROPERTY(EditAnywhere) TObjectPtr<UNiagaraSystem> Tracer;
	UPROPERTY(EditAnywhere) TObjectPtr<UNiagaraSystem> Shell;
	UPROPERTY(EditAnywhere) TObjectPtr<UNiagaraSystem> Impact;
	UPROPERTY(EditAnywhere) TObjectPtr<USoundBase> Fire;
	/** Replaces Fire beyond 60 metres. */
	UPROPERTY(EditAnywhere) TObjectPtr<USoundBase> FireFar;
	UPROPERTY(EditAnywhere) TObjectPtr<USoundBase> Reload;
	UPROPERTY(EditAnywhere) TObjectPtr<USoundBase> Equip;
	UPROPERTY(EditAnywhere) TObjectPtr<USoundBase> Swing;
	/** Added on top for epic and legendary copies. */
	UPROPERTY(EditAnywhere) TObjectPtr<UNiagaraSystem> RarityEffect;
};
UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCWeaponLooks : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	/** By item id. */
	UPROPERTY(EditAnywhere) TMap<int32, FUCWeaponLook> Items;
	/** By class (UCRules::EGunClass), for weapons without an entry of their own. */
	UPROPERTY(EditAnywhere) TArray<FUCWeaponLook> Classes;
};
UCLASS(ClassGroup=(UC), meta=(BlueprintSpawnableComponent))
class UNIQUECOMBAT_API UUCWeaponPresentation : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCWeaponPresentation() { PrimaryComponentTick.bCanEverTick = false; }
	/** Nothing is drawn beyond this, except the far shot sound. */
	static constexpr double DrawDistance = 12000.0;
	void OnWeaponEvent(const FUCWeaponEvent& Event, bool bOwn);
	void OnPhase(UCRules::EWeaponPhase Phase, int32 Ammo);
	/** Debug: uc.HitDebug. */
	void DrawBody(const UCRules::FBodyFrame& Body, bool bHit) const;
	virtual void BeginPlay() override;
private:
	const FUCWeaponLook* Look(const FUCItemDef& D) const;
	FVector MuzzlePoint() const;
	UPROPERTY(Transient) TObjectPtr<UUCWeaponLooks> Looks;
	UPROPERTY(Transient) TObjectPtr<AUCCharacter> Char;
};
