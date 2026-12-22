// UNIQUE COMBAT - Phases 13, 16, 22. Canvas HUD: works with no widget assets. Read-only view of replicated state.
#pragma once
#include "CoreMinimal.h"
#include "Core/UCClasses.h"
#include "Rules/Map.h"
#include "UCMatchHUD.generated.h"
UCLASS()
class UNIQUECOMBAT_API AUCMatchHUD : public AUCHUD
{
	GENERATED_BODY()
public:
	virtual void DrawHUD() override;
	/** Console commands until the menu screens exist. */
	UFUNCTION(Exec) void UCLogin(const FString& Name);
	UFUNCTION(Exec) void UCQueue(const FString& Mode);
	/** Opens the character creator. */
	UFUNCTION(Exec) void UCCreator();
private:
	void Bar(float X, float Y, float W, float Value, const FLinearColor& Color, const FString& Label);
	// Map, in UCMapView.cpp.
	void RefreshMapData();
	void DrawMap(const class AUCMatchGameState& GS, double Now, const UCRules::FMapView& View, float X0, float Y0, float Size, bool bFull);
	void Minimap(const AUCMatchGameState& GS, double Now);
	void FullMap(const AUCMatchGameState& GS, double Now);
	void ToggleMap();
	void CompassStrip();
	// Crosshair, scope, hit marker, ammunition and the spectator line, in UCAimView.cpp.
	void AimView(class AUCPlayerCharacter& Me);
	void SpectatorView();
	double NextUnder = 0.0;
	FLinearColor UnderColor = FLinearColor::White;
	struct FMate { FVector At; double Yaw; int32 Id; };
	TArray<FMate> Team;
	double NextMapData = 0.0;
	UPROPERTY(Transient) TObjectPtr<class UTexture2D> MapPicture;
	UCRules::FMapView MapWindow;
	FVector2D MapLast = FVector2D::ZeroVector;
	float MapMoved = 0.f, PinchWas = 0.f;
	bool bMapOpen = false, bMapBound = false, bMapDrag = false;
	void Touch(float Dt);
	/** F1. Empty in Shipping. */
	void DebugOverlay();
	float SmoothMs = 16.f;
	/** Touch state: finger index driving move/look, or -1. */
	int32 MoveFinger = -1, LookFinger = -1;
	FVector2D MoveOrigin, LookLast;
	uint32 ButtonsDown = 0;
};
