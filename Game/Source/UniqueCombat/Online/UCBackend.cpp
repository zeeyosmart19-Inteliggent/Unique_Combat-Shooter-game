#include "Online/UCBackend.h"
#include "Core/UCLog.h"
#include "Core/UCTelemetry.h"
#include "Engine/GameInstance.h"
#include "GameFramework/PlayerController.h"
#include "HttpModule.h"
#include "Interfaces/IHttpRequest.h"
#include "Interfaces/IHttpResponse.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Guid.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "TimerManager.h"

static void Send(const FString& Url, const FString& Verb, const FString& HeaderName, const FString& HeaderValue, TSharedPtr<FJsonObject> Body, UCBackend::FDone Done)
{
	const TSharedRef<IHttpRequest, ESPMode::ThreadSafe> R = FHttpModule::Get().CreateRequest();
	R->SetURL(Url); R->SetVerb(Verb); R->SetTimeout(10.f);
	R->SetHeader(TEXT("Content-Type"), TEXT("application/json"));
	if (!HeaderValue.IsEmpty()) R->SetHeader(HeaderName, HeaderValue);
	if (Body) { FString Text; FJsonSerializer::Serialize(Body.ToSharedRef(), TJsonWriterFactory<>::Create(&Text)); R->SetContentAsString(Text); }
	R->OnProcessRequestComplete().BindLambda([Done](FHttpRequestPtr, FHttpResponsePtr Res, bool bOk)
	{
		TSharedPtr<FJsonObject> Out;
		if (bOk && Res && Res->GetResponseCode() == 200) FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Res->GetContentAsString()), Out);
		else UE_LOG(LogUCOnline, Warning, TEXT("Backend call failed: %d"), Res ? Res->GetResponseCode() : 0);
		if (Done) Done(Out);
	});
	R->ProcessRequest();
}
FString UCBackend::Env(const TCHAR* Name) { return FPlatformMisc::GetEnvironmentVariable(Name); }
bool UCBackend::IsConfigured() { return !Env(TEXT("UC_BACKEND_URL")).IsEmpty() && !Env(TEXT("UC_SERVER_KEY")).IsEmpty(); }
void UCBackend::ServerPost(const FString& Path, TSharedRef<FJsonObject> Body, FDone Done) { Send(Env(TEXT("UC_BACKEND_URL")) + Path, TEXT("POST"), TEXT("X-Server-Key"), Env(TEXT("UC_SERVER_KEY")), Body, MoveTemp(Done)); }

void UUCBackendClient::Call(const FString& Verb, const FString& Path, TSharedPtr<FJsonObject> Body, UCBackend::FDone Done)
{
	FString Url; GConfig->GetString(TEXT("UniqueCombat.Backend"), TEXT("Url"), Url, GGameIni);
	Send(Url + Path, Verb, TEXT("Authorization"), Token.IsEmpty() ? FString() : TEXT("Bearer ") + Token, Body, MoveTemp(Done));
}
void UUCBackendClient::UCLogin(const FString& Name)
{
	// Guest identity: a random key kept on this device. Platform or EOS accounts replace this before launch.
	FString Key;
	if (!GConfig->GetString(TEXT("UniqueCombat.Device"), TEXT("Key"), Key, GGameUserSettingsIni) || Key.Len() < 32)
	{
		Key = FGuid::NewGuid().ToString() + FGuid::NewGuid().ToString();
		GConfig->SetString(TEXT("UniqueCombat.Device"), TEXT("Key"), *Key, GGameUserSettingsIni); GConfig->Flush(false, GGameUserSettingsIni);
	}
	TSharedRef<FJsonObject> J = MakeShared<FJsonObject>(); J->SetStringField(TEXT("deviceKey"), Key); J->SetStringField(TEXT("name"), Name);
	TWeakObjectPtr<UUCBackendClient> Weak(this);
	const double Began = FPlatformTime::Seconds();
	Call(TEXT("POST"), TEXT("/v1/auth/guest"), J, [Weak, Began](TSharedPtr<FJsonObject> R)
	{
		if (!Weak.IsValid()) return;
		if (R) Weak->Token = R->GetStringField(TEXT("token"));
		UUCTelemetrySubsystem::Record(Weak->GetGameInstance(), TEXT("login"), {{TEXT("method"), TEXT("guest")}, {TEXT("ok"), R ? TEXT("true") : TEXT("false")}, {TEXT("duration_ms"), FString::FromInt((FPlatformTime::Seconds() - Began) * 1000.0)}});
	});
}
void UUCBackendClient::UCQueue(const FString& Mode)
{
	TSharedRef<FJsonObject> J = MakeShared<FJsonObject>(); J->SetStringField(TEXT("mode"), Mode);
	UUCTelemetrySubsystem::Record(GetGameInstance(), TEXT("queue_join"), {{TEXT("mode"), Mode}, {TEXT("region"), TEXT("eu")}});
	TWeakObjectPtr<UUCBackendClient> Weak(this);
	Call(TEXT("POST"), TEXT("/v1/queue"), J, [Weak](TSharedPtr<FJsonObject> R) { if (Weak.IsValid() && R) Weak->GetGameInstance()->GetTimerManager().SetTimer(Weak->PollTimer, Weak.Get(), &UUCBackendClient::Poll, 2.f, true); });
}
void UUCBackendClient::CancelQueue() { GetGameInstance()->GetTimerManager().ClearTimer(PollTimer); Call(TEXT("DELETE"), TEXT("/v1/queue"), nullptr, nullptr); }
void UUCBackendClient::Poll()
{
	TWeakObjectPtr<UUCBackendClient> Weak(this);
	Call(TEXT("GET"), TEXT("/v1/queue"), nullptr, [Weak](TSharedPtr<FJsonObject> R)
	{
		if (!Weak.IsValid() || !R || R->GetStringField(TEXT("state")) != TEXT("matched")) return;
		FTimerManager& Timers = Weak->GetGameInstance()->GetTimerManager();
		if (!Timers.IsTimerActive(Weak->PollTimer)) return;   // a slower duplicate response must not travel twice
		Timers.ClearTimer(Weak->PollTimer);
		if (APlayerController* PC = Weak->GetGameInstance()->GetFirstLocalPlayerController()) PC->ClientTravel(R->GetStringField(TEXT("address")) + TEXT("?Ticket=") + R->GetStringField(TEXT("ticket")), TRAVEL_Absolute);
	});
}
