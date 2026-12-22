// UNIQUE COMBAT - Phase 13. Match configuration, signed result upload with retry and disk fallback, reconnect tokens.
// AUTHORITY ROLE: SERVER only. Keys come from server environment variables, never from the project or a client.
#pragma once
#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Rules/MatchFlow.h"
#include "UCMatchServices.generated.h"
/** Asset /Game/UC/Core/DA_MatchConfig. The numbers of UCRules::FMatchConfig as data. */
UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCMatchConfig : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	UPROPERTY(EditAnywhere) int32 MinPlayers = 20;
	UPROPERTY(EditAnywhere) int32 MaxPlayers = 100;
	UPROPERTY(EditAnywhere) float FillTimeoutSec = 90.f;
	UPROPERTY(EditAnywhere) float CountdownSec = 15.f;
	UPROPERTY(EditAnywhere) float DeploymentSec = 90.f;
	UPROPERTY(EditAnywhere) float EndingSec = 10.f;
	UPROPERTY(EditAnywhere) float PostMatchSec = 20.f;
	UPROPERTY(EditAnywhere) float ReturnSec = 5.f;
	UPROPERTY(EditAnywhere) bool bLateJoinInDeployment = true;
	UCRules::FMatchConfig ToRules() const { UCRules::FMatchConfig C; C.MinPlayers = MinPlayers; C.MaxPlayers = MaxPlayers; C.FillTimeoutSec = FillTimeoutSec; C.CountdownSec = CountdownSec; C.DeploymentSec = DeploymentSec; C.EndingSec = EndingSec; C.PostMatchSec = PostMatchSec; C.ReturnSec = ReturnSec; C.bLateJoinInDeployment = bLateJoinInDeployment; return C; }
};
UCLASS()
class UNIQUECOMBAT_API UUCResultUploader : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	/** SERVER. Signs (HMAC-SHA256, key UC_RESULT_KEY) and sends. Retries 1, 2, 4 ... 30 s; after 8 failures the body is written to Saved/PendingResults and sent again at the next start. */
	void Submit(const FString& MatchId, const TArray<UCRules::FResultRow>& Rows);
private:
	void Send(const FString& Key, TSharedRef<FJsonObject> Body, int32 Attempt);
	void Spill(const FString& Key, TSharedRef<FJsonObject> Body);
	void ResendSpilled();
	TSet<FString> InFlight;
};
/** SERVER. Issues and checks 120 second reconnect tokens bound to match and player (UCRules::MakeReconnectToken). */
UCLASS()
class UNIQUECOMBAT_API UUCReconnectService : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	FString Issue(const FString& MatchId, const FString& PlayerId, double Now) const;
	bool Verify(const FString& MatchId, const FString& PlayerId, const FString& Token, double Now) const;
};
