#include "Core/UCServerLifecycle.h"
#include "Core/UCLog.h"
#include "HttpManager.h"
#include "HttpModule.h"
#include "Misc/CoreDelegates.h"
#include "Misc/FileHelper.h"

void UUCServerLifecycle::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	HealthFile = FPlatformMisc::GetEnvironmentVariable(TEXT("UC_HEALTH_FILE"));
	// On Linux the engine already turns SIGTERM and SIGINT into a normal exit request. This runs before the world is torn down.
	FCoreDelegates::OnEnginePreExit.AddUObject(this, &UUCServerLifecycle::Stop);
	if (!HealthFile.IsEmpty()) BeatHandle = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateUObject(this, &UUCServerLifecycle::Beat), 5.f);
}
void UUCServerLifecycle::Deinitialize()
{
	FCoreDelegates::OnEnginePreExit.RemoveAll(this);
	FTSTicker::GetCoreTicker().RemoveTicker(BeatHandle);
	Super::Deinitialize();
}
bool UUCServerLifecycle::Beat(float)
{
	FFileHelper::SaveStringToFile(LexToString(FDateTime::UtcNow().ToUnixTimestamp()), *HealthFile, FFileHelper::EEncodingOptions::ForceAnsi);
	return true;
}
void UUCServerLifecycle::Stop()
{
	if (bStopped) return;
	bStopped = true;
	UE_LOG(LogUCMatch, Display, TEXT("UC server stopping: uploading results"));
	OnStopping.Broadcast();
	FHttpModule::Get().GetHttpManager().Flush(EHttpFlushReason::Shutdown);   // blocks, up to the [HTTP] limits in DefaultEngine.ini
	UE_LOG(LogUCMatch, Display, TEXT("UC server stopped cleanly"));
}
