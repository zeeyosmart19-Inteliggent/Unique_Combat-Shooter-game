// UNIQUE COMBAT - Developer command plumbing. The commands live in Game/UCCheatManager.cpp. Nothing here works in Shipping.
#pragma once
#include "CoreMinimal.h"
class AUCPlayerController;
namespace UCDev
{
	/** SERVER. Runs one validated command line and returns the text shown to the caller. Set by the Game folder, so Core does not include it. */
	using FHandler = TFunction<FString(AUCPlayerController&, const TArray<FString>&)>;
	UNIQUECOMBAT_API FHandler& Handler();
	/** Standalone and editor play always; a separate server only when started with -UCAllowCheats. Never in Shipping. */
	UNIQUECOMBAT_API bool IsAllowed(const UWorld* World);
}
