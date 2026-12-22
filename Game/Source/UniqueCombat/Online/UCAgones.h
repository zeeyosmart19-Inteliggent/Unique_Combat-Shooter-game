// UNIQUE COMBAT - Phase 15. Agones sidecar client for dedicated servers (REST on localhost:9358; no engine plugin needed).
// AUTHORITY ROLE: SERVER only, and only when AGONES_SDK_HTTP_PORT is set (the fleet's sidecar sets it). Elsewhere every call does nothing.
// STATUS: written, never run against a cluster.
#pragma once
#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "UCAgones.generated.h"
UCLASS()
class UNIQUECOMBAT_API UUCAgonesClient : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	virtual void Deinitialize() override;
	bool IsActive() const { return !BaseUrl.IsEmpty(); }
	/** The map is loaded and the server accepts players: Agones moves the server to Ready (or keeps it Allocated). */
	void MarkReady();
	/** Match over or aborted: Agones removes the server. */
	void Shutdown();
	/** From the allocation annotations uc/match-id and uc/match-key. Empty until the sidecar answered. */
	const FString& GetMatchId() const { return MatchId; }
	const FString& GetMatchKey() const { return MatchKey; }
	/** Players currently connected, for the fleet's player tracking. */
	void SetPlayerCount(int32 N);
private:
	void Post(const FString& Path, const FString& Body);
	void Health();
	void Fetch();
	FString BaseUrl, MatchId, MatchKey; FTimerHandle HealthTimer, FetchTimer;
};
