// UNIQUE COMBAT - Phases 16, 22. Saved player options (GameUserSettings.ini). Client only.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameUserSettings.h"
#include "UCSettings.generated.h"
UCLASS()
class UNIQUECOMBAT_API UUCSettings : public UGameUserSettings
{
	GENERATED_BODY()
public:
	UPROPERTY(Config, BlueprintReadWrite) float LookSensitivity = 1.f;
	UPROPERTY(Config, BlueprintReadWrite) float AdsSensitivity = 0.7f;
	UPROPERTY(Config, BlueprintReadWrite) float TouchLookSensitivity = 1.f;
	UPROPERTY(Config, BlueprintReadWrite) bool bReduceMotion = false;
	/** Horizontal, 80 to 110 degrees. */
	UPROPERTY(Config, BlueprintReadWrite) float FieldOfView = 90.f;
	/** 0 to 1. Explosions and damage. */
	UPROPERTY(Config, BlueprintReadWrite) float CameraShake = 1.f;
	UPROPERTY(Config, BlueprintReadWrite) bool bLeftShoulder = false;
	/** Gamepad and touch only. */
	UPROPERTY(Config, BlueprintReadWrite) bool bAimAssist = true;
	/** Reload by itself when the magazine is empty. */
	UPROPERTY(Config, BlueprintReadWrite) bool bAutoReload = true;
	/** Minimap turns with the player. Off = north up. */
	UPROPERTY(Config, BlueprintReadWrite) bool bRotateMinimap = false;
	UPROPERTY(Config, BlueprintReadWrite) bool bCompass = true;
	// Hold or toggle, per action.
	UPROPERTY(Config, BlueprintReadWrite) bool bToggleSprint = false;
	UPROPERTY(Config, BlueprintReadWrite) bool bToggleCrouch = false;
	UPROPERTY(Config, BlueprintReadWrite) bool bToggleAim = false;
	// Gamepad. Read when the pawn's input is set up.
	UPROPERTY(Config, BlueprintReadWrite) float StickDeadZone = 0.15f;
	UPROPERTY(Config, BlueprintReadWrite) float StickCurve = 1.6f;
	UPROPERTY(Config, BlueprintReadWrite) float StickLookRate = 2.6f;
	/** 0 = not asked, 1 = allowed, 2 = refused. Change through UUCTelemetrySubsystem::SetAllowed. */
	UPROPERTY(Config, BlueprintReadOnly) uint8 TelemetryChoice = 0;
	UPROPERTY(Config) bool bHasRunBefore = false;
	/** Last saved face, hex text (Rules/Appearance.h). The signed-in profile wins over this copy. */
	UPROPERTY(Config) FString Appearance;
	/** Null on dedicated servers. Call SaveConfig after a change. */
	static UUCSettings* GetMutable() { return Cast<UUCSettings>(GetGameUserSettings()); }
	static const UUCSettings* Get() { const UUCSettings* S = Cast<UUCSettings>(GetGameUserSettings()); return S ? S : GetDefault<UUCSettings>(); }
};
