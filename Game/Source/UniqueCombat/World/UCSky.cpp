#include "World/UCSky.h"
#include "Audio/UCFeedback.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/LocalLightComponent.h"
#include "Components/PostProcessComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/VolumetricCloudComponent.h"
#include "Core/UCMaterialParams.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/GameStateBase.h"
#include "GameFramework/PlayerController.h"
#include "NiagaraComponent.h"
#include "NiagaraFunctionLibrary.h"
#include "Net/UnrealNetwork.h"

AUCSkyManager::AUCSkyManager()
{
	bReplicates = true; bAlwaysRelevant = true; SetNetUpdateFrequency(1.f);
	PrimaryActorTick.bCanEverTick = true; PrimaryActorTick.TickInterval = 0.05f; PrimaryActorTick.bAllowTickOnDedicatedServer = false;
	SetRootComponent(CreateDefaultSubobject<USceneComponent>(TEXT("Root")));
	const auto Light = [this](const TCHAR* Name, int32 Index) { UDirectionalLightComponent* L = CreateDefaultSubobject<UDirectionalLightComponent>(Name); L->SetupAttachment(RootComponent); L->SetMobility(EComponentMobility::Movable); L->SetAtmosphereSunLight(true); L->SetAtmosphereSunLightIndex(Index); return L; };
	Sun = Light(TEXT("Sun"), 0); Moon = Light(TEXT("Moon"), 1);
	Sun->DynamicShadowCascades = 4; Sun->DynamicShadowDistanceMovableLight = 20000.f;
	Moon->SetLightColor(FLinearColor(0.55f, 0.68f, 1.f)); Moon->SetCastShadows(false);
	USkyAtmosphereComponent* Air = CreateDefaultSubobject<USkyAtmosphereComponent>(TEXT("Air")); Air->SetupAttachment(RootComponent);
	Clouds = CreateDefaultSubobject<UVolumetricCloudComponent>(TEXT("Clouds")); Clouds->SetupAttachment(RootComponent);
	Ambient = CreateDefaultSubobject<USkyLightComponent>(TEXT("Ambient")); Ambient->SetupAttachment(RootComponent); Ambient->SetMobility(EComponentMobility::Movable); Ambient->bRealTimeCapture = true;
	Fog = CreateDefaultSubobject<UExponentialHeightFogComponent>(TEXT("Fog")); Fog->SetupAttachment(RootComponent);
	Post = CreateDefaultSubobject<UPostProcessComponent>(TEXT("Post")); Post->SetupAttachment(RootComponent); Post->bUnbound = true;
	// Exposure may adapt only a little: everybody should see the same brightness in a doorway.
	Post->Settings.bOverride_AutoExposureMinBrightness = Post->Settings.bOverride_AutoExposureMaxBrightness = true; Post->Settings.AutoExposureMinBrightness = 0.6f; Post->Settings.AutoExposureMaxBrightness = 1.6f;
}
void AUCSkyManager::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCSkyManager, Seed); DOREPLIFETIME(AUCSkyManager, StartTime); DOREPLIFETIME(AUCSkyManager, Forced); }
void AUCSkyManager::BeginPlay()
{
	Super::BeginPlay();
	if (HasAuthority()) { Seed = FMath::RandRange(1, MAX_int32 - 1); StartTime = GetWorld()->GetTimeSeconds(); }
	// Phones: no volumetric clouds and one sky capture instead of a live one.
	if (GetWorld()->GetFeatureLevel() <= ERHIFeatureLevel::ES3_1) { Clouds->SetVisibility(false); Ambient->bRealTimeCapture = false; Ambient->RecaptureSky(); Sun->DynamicShadowCascades = 2; Sun->DynamicShadowDistanceMovableLight = 8000.f; Sun->MarkRenderStateDirty(); }
}
double AUCSkyManager::Elapsed() const { const AGameStateBase* G = GetWorld()->GetGameState(); return FMath::Max(0.0, (G ? G->GetServerWorldTimeSeconds() : GetWorld()->GetTimeSeconds()) - StartTime); }
double AUCSkyManager::GetHour() const { return UCRules::HourAt(static_cast<uint32>(Seed), Elapsed()); }
UCRules::FWeather AUCSkyManager::GetWeather() const { return UCRules::WeatherAt(static_cast<uint32>(Seed), Elapsed(), static_cast<UCRules::EWeather>(FMath::Min<uint8>(Forced, static_cast<uint8>(UCRules::EWeather::Count)))); }
const AUCSkyManager* AUCSkyManager::Get(const UObject* Context)
{
	static TWeakObjectPtr<const AUCSkyManager> Last;
	const UWorld* W = Context ? Context->GetWorld() : nullptr;
	if (!W) return nullptr;
	if (!Last.IsValid() || Last->GetWorld() != W) { Last = nullptr; for (TActorIterator<AUCSkyManager> It(W); It; ++It) { Last = *It; break; } }
	return Last.Get();
}
void AUCSkyManager::Tick(float Dt)
{
	Super::Tick(Dt);
	if (GetNetMode() == NM_DedicatedServer || Seed == 0) return;
	const double Hour = GetHour(), Day = UCRules::Daylight(Hour), High = UCRules::SunHeight(Hour);
	const UCRules::FWeather W = GetWeather();
	const double Azimuth = (Hour - 12.0) * 15.0 + 90.0;   // rises in the east, stands in the south at noon
	Sun->SetWorldRotation(FRotator(-High, Azimuth, 0)); Moon->SetWorldRotation(FRotator(FMath::Min(High, -25.0), Azimuth + 180.0, 0));
	Sun->SetIntensity(8.0 * Day * (1.0 - 0.75 * W.Cloud)); Sun->SetVisibility(Day > 0.0); Sun->SetLightColor(FMath::Lerp(FLinearColor(1.f, 0.55f, 0.3f), FLinearColor(1.f, 0.96f, 0.9f), FMath::Clamp(High / 25.0, 0.0, 1.0)));
	const double Flash = UCRules::LightningFlash(static_cast<uint32>(Seed), Elapsed(), W.Lightning);
	Moon->SetIntensity(0.9 * (1.0 - Day) + 4.0 * Flash); Ambient->SetIntensity(1.0 + 0.8 * (1.0 - Day));   // nights stay readable
	const APlayerController* PC = GetWorld()->GetFirstPlayerController();
	FVector Eye = FVector::ZeroVector; FRotator Aim; if (PC) PC->GetPlayerViewPoint(Eye, Aim);
	if (Flash > 0.5 && FlashWas <= 0.5f) UCCue::Play(this, TEXT("Thunder"), Eye + FVector(0, 0, 20000));
	FlashWas = Flash;
	Fog->SetFogDensity(UCRules::FogDensity(UCRules::Visibility(W))); Fog->SetFogHeightFalloff(0.02f);
	Fog->SetFogInscatteringColor(FMath::Lerp(FMath::Lerp(FLinearColor(0.03f, 0.05f, 0.1f), FLinearColor(0.45f, 0.55f, 0.65f), static_cast<float>(Day)), FLinearColor(0.6f, 0.42f, 0.22f), W.Sand));
	UWorld* World = GetWorld();
	UCMaterialParams::SetScalar(World, TEXT("Wetness"), W.Wet); UCMaterialParams::SetScalar(World, TEXT("Wind"), W.Wind); UCMaterialParams::SetScalar(World, TEXT("Night"), 1.f - Day); UCMaterialParams::SetScalar(World, TEXT("Cloud"), W.Cloud); UCMaterialParams::SetScalar(World, TEXT("Sand"), W.Sand);
	if (W.Rain > 0.05f && !Rain) if (const UUCFeedbackSet* S = UCCue::Set()) if (const FUCCue* C = S->Cues.Find(TEXT("Rain_Loop")); C && C->Effect) Rain = UNiagaraFunctionLibrary::SpawnSystemAtLocation(World, C->Effect, Eye, FRotator::ZeroRotator, FVector(1), false);
	if (Rain) { Rain->SetWorldLocation(Eye + FVector(0, 0, 600)); Rain->SetVariableFloat(TEXT("Strength"), W.Rain); Rain->SetVisibility(W.Rain > 0.05f); }
	const bool bNight = UCRules::IsNightHour(Hour);
	if (bNight == bWasNight && !bFirst) return;
	bWasNight = bNight; bFirst = false;
	for (TObjectIterator<ULocalLightComponent> It; It; ++It) if (It->GetWorld() == World && It->ComponentHasTag(TEXT("UCNightLight"))) It->SetVisibility(bNight);
}
