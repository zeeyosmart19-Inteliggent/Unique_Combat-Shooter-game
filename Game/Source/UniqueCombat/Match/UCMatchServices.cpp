#include "Match/UCMatchServices.h"
#include "Core/UCLog.h"
#include "HAL/FileManager.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Online/UCBackend.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "TimerManager.h"
#include "Engine/GameInstance.h"
#include "Engine/World.h"

static std::string ResultKey() { FString K = UCBackend::Env(TEXT("UC_RESULT_KEY")); if (K.IsEmpty()) K = UCBackend::Env(TEXT("UC_SERVER_KEY")); return TCHAR_TO_UTF8(*K); }
static FString PendingDir() { return FPaths::ProjectSavedDir() / TEXT("PendingResults"); }
void UUCResultUploader::Initialize(FSubsystemCollectionBase& Collection) { Super::Initialize(Collection); if (UCBackend::IsConfigured()) ResendSpilled(); }
void UUCResultUploader::Submit(const FString& MatchId, const TArray<UCRules::FResultRow>& Rows)
{
	if (!UCBackend::IsConfigured() || Rows.IsEmpty()) return;
	std::vector<UCRules::FResultRow> R(Rows.GetData(), Rows.GetData() + Rows.Num());
	const std::string Match = TCHAR_TO_UTF8(*MatchId), Key = ResultKey();
	if (Key.size() < 32) { UE_LOG(LogUCOnline, Error, TEXT("Result key is missing or short; results are not sent")); return; }
	const FString Idem = UTF8_TO_TCHAR(UCRules::ResultIdempotencyKey(Match, R).c_str());
	if (InFlight.Contains(Idem)) return;   // the same results are already on their way
	TSharedRef<FJsonObject> J = MakeShared<FJsonObject>(); TArray<TSharedPtr<FJsonValue>> Arr;
	for (const UCRules::FResultRow& Row : R) { TSharedRef<FJsonObject> O = MakeShared<FJsonObject>(); O->SetStringField(TEXT("playerId"), UTF8_TO_TCHAR(Row.Player.c_str())); O->SetNumberField(TEXT("placement"), Row.Placement); O->SetNumberField(TEXT("eliminations"), Row.Eliminations); O->SetNumberField(TEXT("secondsAlive"), Row.SecondsAlive); Arr.Add(MakeShared<FJsonValueObject>(O)); }
	J->SetStringField(TEXT("match"), MatchId); J->SetArrayField(TEXT("players"), Arr); J->SetStringField(TEXT("idempotencyKey"), Idem); J->SetStringField(TEXT("signature"), UTF8_TO_TCHAR(UCRules::SignResult(Key, Match, R).c_str()));
	InFlight.Add(Idem); Send(Idem, J, 0);
}
void UUCResultUploader::Send(const FString& Key, TSharedRef<FJsonObject> Body, int32 Attempt)
{
	TWeakObjectPtr<UUCResultUploader> Weak(this);
	UCBackend::ServerPost(TEXT("/v1/server/results"), Body, [Weak, Key, Body, Attempt](TSharedPtr<FJsonObject> R)
	{
		UUCResultUploader* Me = Weak.Get(); if (!Me) return;
		if (R) { Me->InFlight.Remove(Key); UE_LOG(LogUCOnline, Display, TEXT("Results accepted (%s)"), *Key.Left(8)); IFileManager::Get().Delete(*(PendingDir() / Key + TEXT(".json"))); return; }
		if (UCRules::ShouldSpill(Attempt + 1)) { Me->Spill(Key, Body); Me->InFlight.Remove(Key); return; }
		FTimerHandle H; if (UWorld* W = Me->GetGameInstance()->GetWorld()) W->GetTimerManager().SetTimer(H, FTimerDelegate::CreateWeakLambda(Me, [Me, Key, Body, Attempt]() { Me->Send(Key, Body, Attempt + 1); }), static_cast<float>(UCRules::RetryDelay(Attempt)), false);
		else Me->Spill(Key, Body);
	});
}
void UUCResultUploader::Spill(const FString& Key, TSharedRef<FJsonObject> Body)
{
	FString Text; TSharedRef<TJsonWriter<>> W = TJsonWriterFactory<>::Create(&Text); FJsonSerializer::Serialize(Body, W);
	FFileHelper::SaveStringToFile(Text, *(PendingDir() / Key + TEXT(".json")));
	UE_LOG(LogUCOnline, Warning, TEXT("Results could not be sent; kept in %s"), *PendingDir());
}
void UUCResultUploader::ResendSpilled()
{
	TArray<FString> Files; IFileManager::Get().FindFiles(Files, *(PendingDir() / TEXT("*.json")), true, false);
	for (const FString& F : Files)
	{
		FString Text; if (!FFileHelper::LoadFileToString(Text, *(PendingDir() / F))) continue;
		TSharedPtr<FJsonObject> J; if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), J) || !J) continue;
		const FString Key = FPaths::GetBaseFilename(F); InFlight.Add(Key); Send(Key, J.ToSharedRef(), 0);   // the backend ignores a repeat by its idempotency key
	}
}
FString UUCReconnectService::Issue(const FString& MatchId, const FString& PlayerId, double Now) const { return UTF8_TO_TCHAR(UCRules::MakeReconnectToken(ResultKey(), TCHAR_TO_UTF8(*MatchId), TCHAR_TO_UTF8(*PlayerId), Now + 120.0).c_str()); }
bool UUCReconnectService::Verify(const FString& MatchId, const FString& PlayerId, const FString& Token, double Now) const { return UCRules::CheckReconnectToken(ResultKey(), TCHAR_TO_UTF8(*MatchId), TCHAR_TO_UTF8(*PlayerId), TCHAR_TO_UTF8(*Token), Now); }
