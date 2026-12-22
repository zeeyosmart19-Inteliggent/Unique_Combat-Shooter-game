// UNIQUE COMBAT - Phases 15, 18-20. JSON calls to Backend/. Secrets come only from server environment variables.
#pragma once
#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "UCBackend.generated.h"
namespace UCBackend
{
	using FDone = TFunction<void(TSharedPtr<FJsonObject>)>;   // null on failure
	UNIQUECOMBAT_API FString Env(const TCHAR* Name);
	/** True on game servers started with UC_BACKEND_URL and UC_SERVER_KEY. */
	UNIQUECOMBAT_API bool IsConfigured();
	UNIQUECOMBAT_API void ServerPost(const FString& Path, TSharedRef<FJsonObject> Body, FDone Done);
}
/** CLIENT. Guest login, then queue and travel. URL from DefaultGame.ini [UniqueCombat.Backend] Url. */
UCLASS()
class UNIQUECOMBAT_API UUCBackendClient : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	UFUNCTION(BlueprintCallable) void UCLogin(const FString& Name);
	/** Mode: solo, duo, squad. */
	UFUNCTION(BlueprintCallable) void UCQueue(const FString& Mode);
	UFUNCTION(BlueprintCallable) void CancelQueue();
	bool IsSignedIn() const { return !Token.IsEmpty(); }
	/** Generic call for shop, friends, party and profile screens. */
	void Call(const FString& Verb, const FString& Path, TSharedPtr<FJsonObject> Body, UCBackend::FDone Done);
private:
	void Poll();
	FString Token;
	FTimerHandle PollTimer;
};
