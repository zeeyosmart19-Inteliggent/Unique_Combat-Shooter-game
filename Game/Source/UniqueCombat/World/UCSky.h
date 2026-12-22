// UNIQUE COMBAT - Phase 06. Sky, sun, moon, clouds, fog, rain and the night lights.
// AUTHORITY ROLE: SERVER sends one seed and a start time. Each client works out the rest from server time.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "Rules/Sky.h"
#include "UCSky.generated.h"
class UDirectionalLightComponent; class USkyLightComponent; class UExponentialHeightFogComponent; class UVolumetricCloudComponent; class UPostProcessComponent; class UNiagaraComponent;
UCLASS()
class UNIQUECOMBAT_API AUCSkyManager : public AActor
{
	GENERATED_BODY()
public:
	AUCSkyManager();
	UPROPERTY(Replicated) int32 Seed = 0;
	UPROPERTY(Replicated) double StartTime = 0.0;
	/** UCRules::EWeather, or Count for the normal schedule. Set by developer commands only. */
	UPROPERTY(Replicated) uint8 Forced = static_cast<uint8>(UCRules::EWeather::Count);
	double GetHour() const;
	UCRules::FWeather GetWeather() const;
	static const AUCSkyManager* Get(const UObject* Context);
	/** 0 dry to 1 wet ground. 0 when the map has no sky manager. */
	static float Wetness(const UObject* Context) { const AUCSkyManager* S = Get(Context); return S ? S->GetWeather().Wet : 0.f; }
	static bool IsNight(const UObject* Context) { const AUCSkyManager* S = Get(Context); return S && UCRules::IsNightHour(S->GetHour()); }
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	double Elapsed() const;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UDirectionalLightComponent> Sun;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UDirectionalLightComponent> Moon;
	UPROPERTY(VisibleAnywhere) TObjectPtr<USkyLightComponent> Ambient;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UExponentialHeightFogComponent> Fog;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UVolumetricCloudComponent> Clouds;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UPostProcessComponent> Post;
	UPROPERTY(Transient) TObjectPtr<UNiagaraComponent> Rain;
	bool bWasNight = false, bFirst = true;
	float FlashWas = 0.f;
};
