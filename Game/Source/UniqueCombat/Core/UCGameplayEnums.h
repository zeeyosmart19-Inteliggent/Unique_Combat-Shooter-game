// UNIQUE COMBAT - Enums shared by items, animation and cosmetics.
#pragma once
#include "CoreMinimal.h"
#include "UCGameplayEnums.generated.h"
/** Picks the pose layer and the action clips. Not a stat: damage and range live in the item. */
UENUM(BlueprintType)
enum class EUCWeaponClass : uint8 { Unarmed, Rifle, SMG, Shotgun, Sniper, Pistol, LMG, Launcher, Throwable, Melee, Pickaxe, BuildTool, Consumable, Count UMETA(Hidden) };
/** Same order as UCRules::EAction. */
UENUM(BlueprintType)
enum class EUCAction : uint8 { None, Equip, Holster, Inspect, ReloadFull, ReloadTactical, Harvest, Build, Heal, Shield, ThrowWindup, ThrowRelease, Emote, HitReact, Count UMETA(Hidden) };
/** Same order as UCRules::ELoco: the states of ABP_UC_Character. */
UENUM(BlueprintType)
enum class EUCLocoState : uint8 { Idle, TurnInPlace, Start, Move, Stop, Pivot, Crouch, Slide, JumpRise, Fall, LandSoft, LandHard, LandHeavy, Swim, Climb, Mantle, Parachute, Glide, Knocked, Count UMETA(Hidden) };
/** Markers placed on clips. Presentation only: the server never waits for one. */
UENUM(BlueprintType)
enum class EUCAnimCue : uint8 { MagOut, MagIn, BoltRelease, HarvestHit, PropAttach, PropDetach, ThrowRelease, WeaponToHand, WeaponToBack, FootLeft, FootRight };
