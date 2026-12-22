// UNIQUE COMBAT - Phase 10. Damage categories shared by all modules.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/DamageType.h"
#include "UCDamageTypes.generated.h"
/** Fall and storm damage: goes straight to health. */
UCLASS() class UNIQUECOMBAT_API UUCDamageType_BypassShield : public UDamageType { GENERATED_BODY() };
/** Harvest tool hits: the only damage that yields materials. */
UCLASS() class UNIQUECOMBAT_API UUCDamageType_Harvest : public UDamageType { GENERATED_BODY() };
