#include "Online/UCAgones.h"
#include "Core/UCLog.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonSerializer.h"
#include "TimerManager.h"
#include "Online/UCBackend.h"

void UUCAgonesClient::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	const FString Port = UCBackend::Env(TEXT("AGONES_SDK_HTTP_PORT"));
	if (!IsRunningDedicatedServer() || Port.IsEmpty()) return;
	BaseUrl = FString::Printf(TEXT("http://localhost:%s"), *Port);
	if (UWorld* W = GetGameInstance()->GetWorld()) { W->GetTimerManager().SetTimer(HealthTimer, FTimerDelegate::CreateUObject(this, &UUCAgonesClient::Health), 5.f, true, 1.f); W->GetTimerManager().SetTimer(FetchTimer, FTimerDelegate::CreateUObject(this, &UUCAgonesClient::Fetch), 2.f, true, 0.5f); }
	UE_LOG(LogUCOnline, Display, TEXT("Agones sidecar at %s"), *BaseUrl);
}
void UUCAgonesClient::Deinitialize() { Super::Deinitialize(); }
void UUCAgonesClient::Post(const FString& Path, const FString& Body)
{
	if (!IsActive()) return;
	TSharedRef<IHttpRequest, ESPMode::ThreadSafe> R = FHttpModule::Get().CreateRequest(); R->SetURL(BaseUrl + Path); R->SetVerb(TEXT("POST")); R->SetHeader(TEXT("Content-Type"), TEXT("application/json")); R->SetContentAsString(Body); R->ProcessRequest();
}
void UUCAgonesClient::Health() { Post(TEXT("/health"), TEXT("{}")); }
void UUCAgonesClient::MarkReady() { Post(TEXT("/ready"), TEXT("{}")); }
void UUCAgonesClient::Shutdown() { Post(TEXT("/shutdown"), TEXT("{}")); }
void UUCAgonesClient::SetPlayerCount(int32 N) { Post(TEXT("/alpha/player/connect"), FString()); (void)N; }   // counted through the Agones counters API once the fleet uses it; kept as a hook
void UUCAgonesClient::Fetch()
{
	if (!IsActive() || !MatchKey.IsEmpty()) return;
	TWeakObjectPtr<UUCAgonesClient> Weak(this);
	TSharedRef<IHttpRequest, ESPMode::ThreadSafe> R = FHttpModule::Get().CreateRequest(); R->SetURL(BaseUrl + TEXT("/gameserver")); R->SetVerb(TEXT("GET"));
	R->OnProcessRequestComplete().BindLambda([Weak](FHttpRequestPtr, FHttpResponsePtr Res, bool bOk)
	{
		UUCAgonesClient* Me = Weak.Get(); if (!Me || !bOk || !Res.IsValid()) return;
		TSharedPtr<FJsonObject> J; if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Res->GetContentAsString()), J) || !J) return;
		const TSharedPtr<FJsonObject>* Meta; const TSharedPtr<FJsonObject>* Ann;
		if (J->TryGetObjectField(TEXT("object_meta"), Meta) && (*Meta)->TryGetObjectField(TEXT("annotations"), Ann)) { (*Ann)->TryGetStringField(TEXT("uc/match-key"), Me->MatchKey); (*Ann)->TryGetStringField(TEXT("uc/match-id"), Me->MatchId); }
	});
	R->ProcessRequest();
}
