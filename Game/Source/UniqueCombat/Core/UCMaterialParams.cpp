#include "Core/UCMaterialParams.h"
#include "Engine/World.h"
#include "Kismet/KismetMaterialLibrary.h"
#include "Materials/MaterialParameterCollection.h"
#include "Misc/PackageName.h"
#include "UObject/StrongObjectPtr.h"

static UMaterialParameterCollection* Shared(const UWorld* W)
{
	if (!W || W->GetNetMode() == NM_DedicatedServer) return nullptr;
	static bool bTried = false;
	static TStrongObjectPtr<UMaterialParameterCollection> C;
	if (!bTried) { bTried = true; if (FPackageName::DoesPackageExist(TEXT("/Game/UC/Core/MPC_UC"))) C.Reset(LoadObject<UMaterialParameterCollection>(nullptr, TEXT("/Game/UC/Core/MPC_UC.MPC_UC"))); }
	return C.Get();
}
void UCMaterialParams::SetScalar(UWorld* W, FName Name, float Value) { if (UMaterialParameterCollection* C = Shared(W)) UKismetMaterialLibrary::SetScalarParameterValue(W, C, Name, Value); }
void UCMaterialParams::SetVector(UWorld* W, FName Name, const FVector& V) { if (UMaterialParameterCollection* C = Shared(W)) UKismetMaterialLibrary::SetVectorParameterValue(W, C, Name, FLinearColor(V.X, V.Y, V.Z, 0.f)); }
