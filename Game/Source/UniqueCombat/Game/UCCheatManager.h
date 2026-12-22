// UNIQUE COMBAT - Developer commands. AUTHORITY: the client only sends text; the SERVER checks and runs it. Empty in Shipping.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/CheatManager.h"
#include "UCCheatManager.generated.h"
class AUCPlayerController;
UCLASS()
class UNIQUECOMBAT_API UUCCheatManager : public UCheatManager
{
	GENERATED_BODY()
public:
	/** SERVER. Installed as UCDev::Handler at module start. Returns the reply for the caller. */
	static FString Run(AUCPlayerController& PC, const TArray<FString>& Words);
	/** Registers the uc.* console commands and the server handler. */
	static void Install();
};
