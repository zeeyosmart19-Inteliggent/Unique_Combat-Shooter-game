// UNIQUE COMBAT - Phase 08. One function for every explosion: grenades, rockets, mines, barrels, vehicles. SERVER only.
#pragma once
#include "CoreMinimal.h"
#include "Rules/Explosive.h"
class AController;
namespace UCBlast
{
	/** Damages players (with cover and shield rules), breaks structures, glass and props, pushes players. ItemId: for the elimination text, or 0. */
	UNIQUECOMBAT_API void Explode(AActor* Source, const FVector& At, const UCRules::FBlast& Blast, AController* By, int32 ItemId);
	/** 0 to 1: how much of a body is open to a point, from three rays. */
	UNIQUECOMBAT_API float Exposure(const UWorld* World, const FVector& From, const AActor& Body, const AActor* Ignore);
}
