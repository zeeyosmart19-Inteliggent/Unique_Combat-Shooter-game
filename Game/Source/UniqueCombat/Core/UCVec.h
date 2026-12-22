// UNIQUE COMBAT - Between Unreal's vectors and the engine-free ones in Rules/.
#pragma once
#include "CoreMinimal.h"
#include "Rules/VecMath.h"
inline FVector V3(const UCRules::FVec3& V) { return FVector(V.X, V.Y, V.Z); }
inline UCRules::FVec3 R3(const FVector& V) { return {V.X, V.Y, V.Z}; }
