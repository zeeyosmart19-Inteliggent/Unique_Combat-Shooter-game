// UNIQUE COMBAT - created by ZEEYO. Phase 05.
// AUTHORITY ROLE: server picks what a dead/waiting player may watch; client only requests next/prev.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/SpectatorPawn.h"
#include "Rules/Net.h"
#include "UCSpectatorPawn.generated.h"

/** Free-fly pawn for waiting players and a follow-camera cycle for eliminated players. */
UCLASS()
class UNIQUECOMBAT_API AUCSpectatorPawn : public ASpectatorPawn
{
	GENERATED_BODY()
public:
	/** Ask the server to follow the next/previous living player. Phase 13 swaps the candidate filter to "alive and in match". */
	UFUNCTION(BlueprintCallable) void CycleTarget(int32 Direction);
	UFUNCTION(Server, Reliable) void ServerCycleTarget(int32 Direction);
	UCRules::FTokenBucket CycleLimit{5, 5};

	/** Pure helper (unit-tested): index of the next candidate, wrapping, or INDEX_NONE if empty. */
	static int32 NextIndex(int32 Current, int32 Direction, int32 Count);

private:
	int32 CurrentIndex = INDEX_NONE;
};
