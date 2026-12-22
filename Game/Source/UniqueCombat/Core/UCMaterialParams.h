// UNIQUE COMBAT - One optional material parameter collection, /Game/UC/Core/MPC_UC, for values many materials share. Client only.
// Made by Tools/unreal/build_materials.py. Without it these calls do nothing.
#pragma once
#include "CoreMinimal.h"
class UWorld;
namespace UCMaterialParams
{
	UNIQUECOMBAT_API void SetScalar(UWorld* World, FName Name, float Value);
	UNIQUECOMBAT_API void SetVector(UWorld* World, FName Name, const FVector& Value);
}
