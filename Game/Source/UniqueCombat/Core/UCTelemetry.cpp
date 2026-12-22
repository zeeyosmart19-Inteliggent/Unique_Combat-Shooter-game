#include "Core/UCTelemetry.h"
#include "Core/UCClasses.h"
#include "Core/UCLog.h"
#include "Core/UCSettings.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/GameInstance.h"
#include "Engine/NetConnection.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "GenericPlatform/GenericPlatformCrashContext.h"
#include "HAL/FileManager.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"
#include "Internationalization/Culture.h"
#include "Internationalization/Internationalization.h"
#include "Misc/App.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/CoreDelegates.h"
#include "Misc/FileHelper.h"
#include "Misc/Guid.h"
#include "Misc/Paths.h"
#include "Rules/Telemetry.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"

static std::string Utf8(const FString& S) { return std::string(TCHAR_TO_UTF8(*S)); }
static FString MarkerPath() { return FPaths::ProjectSavedDir() / (IsRunningDedicatedServer() ? TEXT("uc_server.run") : TEXT("uc_client.run")); }

void FUCBreadcrumbs::Serialize(const TCHAR* Text, ELogVerbosity::Type Verbosity, const FName& Category)
{
	if ((Verbosity & ELogVerbosity::VerbosityMask) > ELogVerbosity::Warning || !Category.ToString().StartsWith(TEXT("LogUC"))) return;
	const FString Raw = FString(Text).Left(200);
	const FString Line = FString::Printf(TEXT("%s: %s"), *Category.ToString(), UCRules::LooksSensitive(Utf8(Raw)) ? TEXT("[removed: looked like private data]") : *Raw);
	FScopeLock Guard(&Lock);
	if (Lines.Num() >= Max) Lines.RemoveAt(0);
	Lines.Add(Line);
	FGenericCrashContext::SetGameData(TEXT("UCBreadcrumbs"), FString::Join(Lines, TEXT("\n")));
}

TSharedPtr<FJsonObject> UUCTelemetrySubsystem::BuildEvent(FName Name, const TMap<FString, FString>& Fields, const FString& Session, int64 UnixMs)
{
	const std::string Event = Utf8(Name.ToString());
	if (!UCRules::FindEvent(Event)) { UE_LOG(LogUCCore, Warning, TEXT("Telemetry event %s is not in the catalogue"), *Name.ToString()); return nullptr; }
	TSharedRef<FJsonObject> J = MakeShared<FJsonObject>();
	J->SetStringField(TEXT("event"), UTF8_TO_TCHAR(UCRules::FindEvent(Event)->Name));
	J->SetNumberField(TEXT("t"), static_cast<double>(UnixMs));
	J->SetStringField(TEXT("session_id"), Session);
	J->SetStringField(TEXT("build"), FApp::GetBuildVersion());
	J->SetStringField(TEXT("platform"), FPlatformProperties::IniPlatformName());
	for (const TPair<FString, FString>& F : Fields)
	{
		// Log the field name only. The value may be the private part.
		if (!UCRules::MaySend(Event, Utf8(F.Key), Utf8(F.Value))) { UE_LOG(LogUCCore, Warning, TEXT("Telemetry field %s.%s dropped"), *Name.ToString(), *F.Key); continue; }
		const FString Key = UTF8_TO_TCHAR(UCRules::FindField(Event, Utf8(F.Key))->Name);
		switch (UCRules::FindField(Event, Utf8(F.Key))->Type)
		{
		case UCRules::EFieldType::Int:    J->SetNumberField(Key, static_cast<double>(FCString::Atoi64(*F.Value))); break;
		case UCRules::EFieldType::Float:  { const double V = FCString::Atod(*F.Value); if (FMath::IsFinite(V)) J->SetNumberField(Key, V); } break;
		case UCRules::EFieldType::Bool:   J->SetBoolField(Key, F.Value.ToBool()); break;
		case UCRules::EFieldType::String: J->SetStringField(Key, F.Value); break;
		}
	}
	return J;
}

bool UUCTelemetrySubsystem::IsAllowed() const { return !Url.IsEmpty() && UCRules::MayCollect(UUCSettings::Get()->TelemetryChoice, bRequireConsent, IsRunningDedicatedServer()); }
bool UUCTelemetrySubsystem::NeedsConsent() const { return bRequireConsent && !IsRunningDedicatedServer() && UUCSettings::Get()->TelemetryChoice == 0; }
void UUCTelemetrySubsystem::SetAllowed(bool bAllow)
{
	if (UUCSettings* S = Cast<UUCSettings>(UGameUserSettings::GetGameUserSettings())) { S->TelemetryChoice = bAllow ? 1 : 2; S->SaveSettings(); }
	if (!bAllow) Queue.Empty();
}
void UUCTelemetrySubsystem::Record(const UObject* Context, FName Name, const TMap<FString, FString>& Fields)
{
	const UWorld* W = GEngine ? GEngine->GetWorldFromContextObject(Context, EGetWorldErrorMode::ReturnNull) : nullptr;
	if (UUCTelemetrySubsystem* T = W && W->GetGameInstance() ? W->GetGameInstance()->GetSubsystem<UUCTelemetrySubsystem>() : nullptr) T->RecordEvent(Name, Fields);
}
void UUCTelemetrySubsystem::RecordEvent(FName Name, const TMap<FString, FString>& Fields)
{
	if (!IsAllowed()) return;   // nothing is stored before the player agrees
	const std::string Event = Utf8(Name.ToString());
	const UCRules::FTelemetryEvent* E = UCRules::FindEvent(Event);
	if (E && !UCRules::IsSampled(Utf8(SessionId), Event, E->Sample)) return;
	const TSharedPtr<FJsonObject> J = BuildEvent(Name, Fields, SessionId, (FDateTime::UtcNow() - FDateTime(1970, 1, 1)).GetTotalMilliseconds());
	if (!J) return;
	if (Queue.Num() >= MaxQueued) Queue.RemoveAt(0);
	Queue.Add(J);
}

void UUCTelemetrySubsystem::Flush()
{
	if (Queue.IsEmpty() || bSending || !IsAllowed()) return;
	const int32 N = FMath::Min(Queue.Num(), MaxBatch);
	TArray<TSharedPtr<FJsonObject>> Batch(Queue.GetData(), N);
	Queue.RemoveAt(0, N);
	TArray<TSharedPtr<FJsonValue>> Rows;
	for (const TSharedPtr<FJsonObject>& J : Batch) Rows.Add(MakeShared<FJsonValueObject>(J));
	TSharedRef<FJsonObject> Body = MakeShared<FJsonObject>();
	Body->SetArrayField(TEXT("events"), Rows);
	FString Text; FJsonSerializer::Serialize(Body, TJsonWriterFactory<>::Create(&Text));
	const TSharedRef<IHttpRequest, ESPMode::ThreadSafe> R = FHttpModule::Get().CreateRequest();
	R->SetURL(Url); R->SetVerb(TEXT("POST")); R->SetTimeout(10.f);
	R->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
	R->SetContentAsString(Text);
	bSending = true;
	TWeakObjectPtr<UUCTelemetrySubsystem> Weak(this);
	R->OnProcessRequestComplete().BindLambda([Weak, Batch](FHttpRequestPtr, FHttpResponsePtr Res, bool bOk)
	{
		UUCTelemetrySubsystem* Self = Weak.Get();
		if (!Self) return;
		Self->bSending = false;
		const int32 Code = bOk && Res ? Res->GetResponseCode() : 0;
		if (Code >= 200 && Code < 300) { Self->Failures = 0; return; }
		// Keep the batch for network trouble and server faults; a 4xx would fail the same way again.
		Self->Failures = FMath::Min(Self->Failures + 1, 6);
		if ((Code == 0 || Code == 429 || Code >= 500) && Self->IsAllowed() && Self->Queue.Num() + Batch.Num() <= MaxQueued) Self->Queue.Insert(Batch, 0);
		UE_LOG(LogUCOnline, Verbose, TEXT("Telemetry send failed: %d"), Code);
	});
	R->ProcessRequest();
}

void UUCTelemetrySubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	GConfig->GetString(TEXT("UniqueCombat.Telemetry"), TEXT("Url"), Url, GGameIni);
	if (const FString Override = FPlatformMisc::GetEnvironmentVariable(TEXT("UC_TELEMETRY_URL")); !Override.IsEmpty()) Url = Override;
	GConfig->GetBool(TEXT("UniqueCombat.Telemetry"), TEXT("bRequireConsent"), bRequireConsent, GGameIni);
	SessionId = FGuid::NewGuid().ToString(EGuidFormats::DigitsWithHyphensLower);
	StartedAt = FPlatformTime::Seconds(); NextFlush = StartedAt + 10.0; NextPerf = StartedAt + 60.0;
	GLog->AddOutputDevice(&Breadcrumbs);
	CheckLastRun();
	RecordEvent(TEXT("app_start"), {
		{TEXT("locale"), FInternationalization::Get().GetCurrentCulture()->GetName()}, {TEXT("cpu_cores"), FString::FromInt(FPlatformMisc::NumberOfCores())},
		{TEXT("ram_gb"), FString::FromInt(FPlatformMemory::GetConstants().TotalPhysicalGB)},
		{TEXT("gpu_tier"), FString::FromInt(IsRunningDedicatedServer() ? 0 : UUCSettings::Get()->ScalabilityQuality.GetSingleQualityLevel())},
		{TEXT("first_run"), UUCSettings::Get()->bHasRunBefore ? TEXT("false") : TEXT("true")}});
	if (UUCSettings* S = Cast<UUCSettings>(UGameUserSettings::GetGameUserSettings()); S && !S->bHasRunBefore) { S->bHasRunBefore = true; S->SaveSettings(); }
	// Phones may kill a background app without warning, so send and mark a clean stop when it loses focus.
	FCoreDelegates::ApplicationWillEnterBackgroundDelegate.AddWeakLambda(this, [this]() { Flush(); IFileManager::Get().Delete(*MarkerPath(), false, true, true); });
	FCoreDelegates::ApplicationHasEnteredForegroundDelegate.AddWeakLambda(this, [this]() { WriteRunMarker(); });
	TickHandle = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateUObject(this, &UUCTelemetrySubsystem::Tick));
}
void UUCTelemetrySubsystem::Deinitialize()
{
	bSending = false; Flush();   // the HTTP module gets a short time to finish during shutdown
	FTSTicker::GetCoreTicker().RemoveTicker(TickHandle);
	GLog->RemoveOutputDevice(&Breadcrumbs);
	IFileManager::Get().Delete(*MarkerPath(), false, true, true);
	Super::Deinitialize();
}
void UUCTelemetrySubsystem::WriteRunMarker() const
{
	const UWorld* W = GetWorld();
	FFileHelper::SaveStringToFile(FString::Printf(TEXT("%s\n%d\n%s"), FApp::GetBuildVersion(), FMath::FloorToInt(FPlatformTime::Seconds() - StartedAt), W ? *W->GetMapName() : TEXT("")), *MarkerPath());
}
void UUCTelemetrySubsystem::CheckLastRun()
{
#if !WITH_EDITOR   // several editor sessions share one Saved folder
	TArray<FString> L;
	if (FFileHelper::LoadFileToStringArray(L, *MarkerPath()) && L.Num() >= 3)
		RecordEvent(TEXT("crash"), {{TEXT("previous_build"), L[0]}, {TEXT("uptime_s"), L[1]}, {TEXT("map"), L[2]}});
#endif
	WriteRunMarker();
}
bool UUCTelemetrySubsystem::Tick(float Dt)
{
	SamplePerformance(Dt);
	const double Now = FPlatformTime::Seconds();
	if (Now >= NextFlush) { Flush(); NextFlush = Now + 10.0 * (1 << Failures); }   // 10 s, backing off to about 10 minutes
	return true;
}
void UUCTelemetrySubsystem::SamplePerformance(float Dt)
{
	if (FrameMs.Num() < 7200) FrameMs.Add(Dt * 1000.f);
	const double Now = FPlatformTime::Seconds();
	if (Now < NextPerf || FrameMs.IsEmpty()) return;
	NextPerf = Now + 60.0;
	WriteRunMarker();
	double Sum = 0.0; for (const float F : FrameMs) Sum += F;
	FrameMs.Sort();
	const float P95 = FrameMs[FMath::Min(FrameMs.Num() - 1, FrameMs.Num() * 95 / 100)];
	TMap<FString, FString> F = {
		{TEXT("fps"), FString::SanitizeFloat(Sum > 0.0 ? FrameMs.Num() * 1000.0 / Sum : 0.0)}, {TEXT("frame_ms_p95"), FString::SanitizeFloat(P95)},
		{TEXT("memory_mb"), FString::FromInt(static_cast<int32>(FPlatformMemory::GetStats().UsedPhysical / 1048576))}};
	FrameMs.Reset();
	if (const UWorld* W = GetWorld())
	{
		F.Add(TEXT("map"), W->GetMapName());
		if (const AUCGameState* G = W->GetGameState<AUCGameState>()) F.Add(TEXT("server_tick_ms"), FString::SanitizeFloat(G->ServerTickMs));
		if (const APlayerController* PC = IsRunningDedicatedServer() ? nullptr : GetGameInstance()->GetFirstLocalPlayerController())
		{
			F.Add(TEXT("quality"), FString::FromInt(UUCSettings::Get()->ScalabilityQuality.GetSingleQualityLevel()));
			if (PC->PlayerState) F.Add(TEXT("ping_ms"), FString::SanitizeFloat(PC->PlayerState->GetPingInMilliseconds()));
			if (const UNetConnection* C = PC->GetNetConnection()) F.Add(TEXT("loss_pct"), FString::SanitizeFloat(C->GetInLossPercentage().GetAvgLossPercentage() * 100.f));
		}
	}
	RecordEvent(TEXT("perf_sample"), F);
}
