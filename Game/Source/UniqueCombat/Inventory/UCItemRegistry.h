// UNIQUE COMBAT - Phases 08-09. Item data, identical on client and server. Guns: Content-Data/weapons/weapons.csv. Thrown things: Rules/Explosive.h. Close combat: Rules/Melee.h.
#pragma once
#include "CoreMinimal.h"
#include "Core/UCGameplayEnums.h"
#include "Rules/Explosive.h"
#include "Rules/Melee.h"
#include "Rules/Weapon.h"
#include "Rules/Inventory.h"
enum class EUCItemType : uint8 { Weapon, HarvestTool, Heal, Shield, Melee, Throwable, Ammo };
/** Same order as UCRules::EAmmo. */
enum class EUCAmmo : uint8 { None, Light, Medium, Heavy, Shells, Rockets, Count };
struct FUCItemDef
{
	int32 Id = 0;
	FText Name;
	EUCItemType Type = EUCItemType::Weapon;
	EUCAmmo Ammo = EUCAmmo::None;
	EUCWeaponClass Class = EUCWeaponClass::Consumable;   // animation only
	int32 MaxStack = 1;
	float UseSeconds = 0.f, Restore = 0.f, RestoreCap = 100.f;
	UCRules::FWeaponStats Weapon;
	const UCRules::FMelee* Melee = nullptr;
	const UCRules::FThrowable* Throw = nullptr;
	UCRules::EGunClass Gun = UCRules::EGunClass::Rifle;
	/** Works with the head under water. No item does yet. */
	bool bUnderwater = false;
	float EquipSeconds = 0.25f;
};
namespace UCItems
{
	constexpr int32 HarvestToolId = 1;
	UNIQUECOMBAT_API const FUCItemDef* Find(int32 Id);
	UNIQUECOMBAT_API const std::vector<UCRules::FLootEntry>& DefaultLoot();
	/** The pickup that holds this ammunition. */
	UNIQUECOMBAT_API int32 AmmoItem(EUCAmmo Type);
	UNIQUECOMBAT_API FLinearColor RarityColor(UCRules::ERarity R);
}
