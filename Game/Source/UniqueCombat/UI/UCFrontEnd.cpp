#include "UI/UCFrontEnd.h"
#include "Core/UCLog.h"
#include "Engine/Engine.h"
#include "GameFramework/GameUserSettings.h"
#include "HAL/PlatformMisc.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"

static FString SettingsPath() { return FPaths::ProjectSavedDir() / TEXT("UC_Settings.txt"); }
void UUCFrontEnd::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	FString Text; if (FFileHelper::LoadFileToString(Text, *SettingsPath())) Settings.Load(TCHAR_TO_UTF8(*Text));   // damaged files fall back to defaults, never crash
#if PLATFORM_ANDROID || PLATFORM_IOS
	const bool bMobile = true;
#else
	const bool bMobile = false;
#endif
	Tier = UCRules::ClassifyDevice(bMobile, false, static_cast<int>(FPlatformMemory::GetConstants().TotalPhysical / (1024 * 1024)), 50);   // GPU score comes from the benchmark in the first-run flow
	ApplyLive();
}
void UUCFrontEnd::Deinitialize() { SaveSettings(); Super::Deinitialize(); }
double UUCFrontEnd::SetSetting(const FString& Id, double Value)
{
	const double V = Settings.Set(TCHAR_TO_UTF8(*Id), Value);
	if (V != V) { UE_LOG(LogUCCore, Warning, TEXT("Unknown setting %s"), *Id); return 0; }
	const UCRules::FSettingDef* D = UCRules::FindSetting(TCHAR_TO_UTF8(*Id));
	if (D && D->Apply == UCRules::EApply::Live) ApplyLive();
	OnChanged.Broadcast(); return V;
}
double UUCFrontEnd::GetSetting(const FString& Id) const { return Settings.Get(TCHAR_TO_UTF8(*Id)); }
void UUCFrontEnd::ApplyDisplay()
{
	Revert.Begin(Settings, {"window_mode", "resolution_index", "upscaler"}, FPlatformTime::Seconds());   // NOTE: Begin must see the OLD values, so the widget calls ApplyDisplay before it writes the new ones into UGameUserSettings
	if (UGameUserSettings* G = GEngine ? GEngine->GetGameUserSettings() : nullptr) G->ApplySettings(false);
}
void UUCFrontEnd::ConfirmDisplay() { Revert.Confirm(); SaveSettings(); }
void UUCFrontEnd::Tick(double Now) { if (Revert.bActive && Now >= Revert.Deadline) { Revert.Tick(Settings, Now); ApplyLive(); OnChanged.Broadcast(); } }
void UUCFrontEnd::SaveSettings() { FFileHelper::SaveStringToFile(UTF8_TO_TCHAR(Settings.Serialize().c_str()), *SettingsPath()); Settings.MarkSaved(); }
void UUCFrontEnd::ApplyLive()
{
	if (UGameUserSettings* G = GEngine ? GEngine->GetGameUserSettings() : nullptr)
	{
		G->SetVSyncEnabled(Settings.GetBool("vsync")); G->SetOverallScalabilityLevel(static_cast<int32>(Settings.Get("quality_preset")));
	}
	static IConsoleVariable* Scale = IConsoleManager::Get().FindConsoleVariable(TEXT("r.ScreenPercentage"));
	if (Scale) Scale->Set(static_cast<float>(Settings.Get("render_scale") * 100.0), ECVF_SetByGameSetting);
}
