#include "Inventory/UCItemDefinition.h"
#include "Core/UCLog.h"
#include "Engine/AssetManager.h"
#include "Misc/DataValidation.h"

#if WITH_EDITOR
EDataValidationResult UUCItemDefinition::IsDataValid(FDataValidationContext& Context) const
{
	EDataValidationResult R = Super::IsDataValid(Context);
	if (ItemId <= 0) { Context.AddError(FText::FromString(TEXT("ItemId must be positive and unique"))); R = EDataValidationResult::Invalid; }
	if (DisplayName.IsEmpty()) { Context.AddError(FText::FromString(TEXT("DisplayName is empty"))); R = EDataValidationResult::Invalid; }
	if (Kind != EUCItemKind::Weapon && Kind != EUCItemKind::KeyItem && MaxStack < 1) { Context.AddError(FText::FromString(TEXT("MaxStack must be at least 1"))); R = EDataValidationResult::Invalid; }
	return R;
}
#endif

void UUCItemRegistrySubsystem::Initialize(FSubsystemCollectionBase& Collection)
{
	Super::Initialize(Collection);
	UAssetManager& AM = UAssetManager::Get();
	TArray<FAssetData> Assets; AM.GetPrimaryAssetDataList(FPrimaryAssetType(TEXT("Item")), Assets);
	for (const FAssetData& A : Assets)
	{
		const UUCItemDefinition* D = Cast<UUCItemDefinition>(A.GetAsset());
		if (!D) continue;
		UCRules::FItemRow Row; Row.Id = D->ItemId; Row.Name = TCHAR_TO_UTF8(*D->DisplayName.ToString()); Row.Kind = static_cast<UCRules::EItemKind>(D->Kind); Row.MaxStack = D->MaxStack;
		const UCRules::ERegistryError E = Rules.Add(Row);
		if (E != UCRules::ERegistryError::None) { UE_LOG(LogUCInventory, Error, TEXT("Item %s rejected (code %d): id %d"), *A.AssetName.ToString(), static_cast<int32>(E), D->ItemId); continue; }
		ById.Add(D->ItemId, D);
	}
	UE_LOG(LogUCInventory, Display, TEXT("Item registry: %d items, hash %s"), static_cast<int32>(Rules.Num()), *Hash().Left(12));
}
const UUCItemDefinition* UUCItemRegistrySubsystem::GetItem(int32 ItemId) const { const TObjectPtr<const UUCItemDefinition>* D = ById.Find(ItemId); return D ? D->Get() : nullptr; }
