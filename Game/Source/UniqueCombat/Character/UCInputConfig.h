// UNIQUE COMBAT - Client-only input data: actions, mapping contexts, rebinding, stick feel. The layout table is Rules/Input.h.
#pragma once
#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "InputAction.h"
#include "InputModifiers.h"
#include "UserSettings/EnhancedInputUserSettings.h"
#include "UCInputConfig.generated.h"
class UInputMappingContext;

/** Same order as UCRules::EInputContext. */
UENUM(BlueprintType)
enum class EUCInputContext : uint8 { Ground, Airborne, Swim, Parachute, Vehicle, Build, Spectator, UI, Count UMETA(Hidden) };

/** An action the player can rebind. */
UCLASS()
class UNIQUECOMBAT_API UUCInputAction : public UInputAction
{
	GENERATED_BODY()
public:
	void MakeMappable(FName Name);
};

UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCInputConfig : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	/** Contexts by EUCInputContext. GroundContext is used when the Ground entry is empty, so older assets keep working. */
	UPROPERTY(EditAnywhere, Category="Contexts") TMap<EUCInputContext, TObjectPtr<UInputMappingContext>> Contexts;
	UPROPERTY(EditAnywhere, Category="Contexts") TObjectPtr<UInputMappingContext> GroundContext;
	/** Every action by its name in Rules/Input.h. */
	UPROPERTY(EditAnywhere, Category="Actions") TMap<FName, TObjectPtr<UInputAction>> Actions;
	UPROPERTY(EditAnywhere, Category="Actions") TObjectPtr<UInputAction> Move;      // Axis2D
	UPROPERTY(EditAnywhere, Category="Actions") TObjectPtr<UInputAction> Look;      // Axis2D
	UPROPERTY(EditAnywhere, Category="Actions") TObjectPtr<UInputAction> Jump;      // Bool
	UPROPERTY(EditAnywhere, Category="Actions") TObjectPtr<UInputAction> Sprint;    // Bool
	UPROPERTY(EditAnywhere, Category="Actions") TObjectPtr<UInputAction> Crouch;    // Bool
	UPROPERTY(EditAnywhere, Category="Actions") TObjectPtr<UInputAction> Aim;       // Bool
	UPROPERTY(EditAnywhere, Category="Actions") TObjectPtr<UInputAction> SwapShoulder; // Bool
	UPROPERTY(EditAnywhere, Category="Actions") TObjectPtr<UInputAction> Deploy;    // Bool: open glider while in freefall

	const UInputAction* Find(FName Action) const;
	UInputMappingContext* FindContext(EUCInputContext Context) const;
	/** One shared default built from Rules/Input.h. Shared on purpose: rebinding is tied to these objects. */
	static UUCInputConfig* GetDefaultConfig();
};

/** Dead zone, curve and speed for sticks, read live from the settings, plus the aim-assist hook. */
UCLASS()
class UNIQUECOMBAT_API UUCStickModifier : public UInputModifier
{
	GENERATED_BODY()
public:
	UPROPERTY() bool bLook = false;
protected:
	virtual FInputActionValue ModifyRaw_Implementation(const UEnhancedPlayerInput* PlayerInput, FInputActionValue CurrentValue, float DeltaTime) override;
};

UENUM(BlueprintType)
enum class EUCRebindResult : uint8 { Ok, Conflict, ReservedKey, NotRebindable, Failed };

/** Saved key bindings. Enhanced Input creates one per local player (DefaultEngine.ini) and saves it to its own slot. */
UCLASS()
class UNIQUECOMBAT_API UUCInputSettings : public UEnhancedInputUserSettings
{
	GENERATED_BODY()
public:
	static UUCInputSettings* Get(const APlayerController* PC);
	/** Gamepad keys change the gamepad binding, all others the keyboard and mouse binding. With bSwap a clashing action receives the old key. */
	UFUNCTION(BlueprintCallable, Category="UC|Input") EUCRebindResult Rebind(FName Action, FKey NewKey, bool bSwap, FName& OutConflict);
	UFUNCTION(BlueprintPure, Category="UC|Input") FKey GetKey(FName Action, bool bGamepad) const;
	UFUNCTION(BlueprintCallable, Category="UC|Input") void ResetAction(FName Action);
	UFUNCTION(BlueprintCallable, Category="UC|Input") void ResetAll();
private:
	bool Find(FName Action, bool bGamepad, FPlayerKeyMapping& Out) const;
	bool Map(FName Action, bool bGamepad, FKey Key);
	void Store();
};
