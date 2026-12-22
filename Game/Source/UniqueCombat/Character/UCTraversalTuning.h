// UNIQUE COMBAT - created by ZEEYO. Phase 05.
// AUTHORITY ROLE: read-only data, identical on client and server. The rules are in Rules/Traversal.h.
#pragma once
#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "Rules/Traversal.h"
#include "UCTraversalTuning.generated.h"

/** Freefall, glide, ledge, ladder and water numbers. Designers edit DA_TraversalTuning. Speeds in cm/s, heights in cm. */
UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCTraversalTuning : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	// ---- Freefall. Looking down = dive (fast, steep); looking level = flare (slow, far).
	UPROPERTY(EditAnywhere, Category="Freefall") float FlareFallSpeed = 3200.f;
	UPROPERTY(EditAnywhere, Category="Freefall") float DiveFallSpeed = 5500.f;
	/** 2222 cm/s = 80 km/h. */
	UPROPERTY(EditAnywhere, Category="Freefall") float FlareForwardSpeed = 2222.f;
	UPROPERTY(EditAnywhere, Category="Freefall") float DiveForwardSpeed = 900.f;
	/** Camera pitch (degrees looking down) at which the dive is at full strength. */
	UPROPERTY(EditAnywhere, Category="Freefall") float DiveFullPitchDeg = 60.f;
	UPROPERTY(EditAnywhere, Category="Freefall") float VerticalAccel = 2500.f;
	UPROPERTY(EditAnywhere, Category="Freefall") float HorizontalAccel = 1800.f;
	UPROPERTY(EditAnywhere, Category="Freefall") float IdleForwardFraction = 0.5f;

	// ---- Glider
	UPROPERTY(EditAnywhere, Category="Glide") float GlideFallSpeed = 650.f;
	UPROPERTY(EditAnywhere, Category="Glide") float GlideForwardSpeed = 900.f;
	UPROPERTY(EditAnywhere, Category="Glide") float GlideTurnDegPerSecond = 95.f;
	UPROPERTY(EditAnywhere, Category="Glide") float GlideBankDeg = 35.f;
	/** Pulling back before landing: slower and flatter. */
	UPROPERTY(EditAnywhere, Category="Glide") float FlareGlideFallSpeed = 300.f;
	UPROPERTY(EditAnywhere, Category="Glide") float FlareGlideForwardSpeed = 550.f;
	/** Opens by itself below this height, so nobody dies from forgetting. */
	UPROPERTY(EditAnywhere, Category="Glide") float AutoDeployHeight = 12000.f;
	UPROPERTY(EditAnywhere, Category="Glide") float MinDeployHeight = 600.f;
	/** Above this height the same button closes the glider again. Must be higher than AutoDeployHeight. */
	UPROPERTY(EditAnywhere, Category="Glide") float MinCutHeight = 15000.f;
	UPROPERTY(EditAnywhere, Category="Glide") float GroundTraceLength = 60000.f;

	// ---- Ledges
	UPROPERTY(EditAnywhere, Category="Ledge") float LedgeMinHeight = 50.f;
	UPROPERTY(EditAnywhere, Category="Ledge") float LedgeMaxHeight = 220.f;
	/** Lower than this is a vault and keeps speed. Player-built walls can only be vaulted, never climbed. */
	UPROPERTY(EditAnywhere, Category="Ledge") float VaultMaxHeight = 120.f;
	UPROPERTY(EditAnywhere, Category="Ledge") float VaultThickness = 70.f;
	UPROPERTY(EditAnywhere, Category="Ledge") float LedgeReach = 90.f;

	UPROPERTY(EditAnywhere, Category="Ladder") float LadderSpeed = 250.f;
	UPROPERTY(EditAnywhere, Category="Ladder") float LadderJumpSpeed = 420.f;

	// ---- Water
	UPROPERTY(EditAnywhere, Category="Water") float SwimSpeed = 350.f;
	UPROPERTY(EditAnywhere, Category="Water") float SwimSprintSpeed = 550.f;
	UPROPERTY(EditAnywhere, Category="Water") float UnderwaterScale = 0.85f;

	UCRules::FAirTuning Air() const;
	UCRules::FLedgeTuning Ledge() const { return {LedgeMinHeight, LedgeMaxHeight, VaultMaxHeight, VaultThickness, 0.3f, 0.7f}; }
	UCRules::FWaterTuning Water() const { UCRules::FWaterTuning T; T.Speed = SwimSpeed; T.Fast = SwimSprintSpeed; T.UnderScale = UnderwaterScale; return T; }
};
