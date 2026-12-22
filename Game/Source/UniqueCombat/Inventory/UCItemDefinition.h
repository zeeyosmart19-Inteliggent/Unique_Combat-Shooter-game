// UNIQUE COMBAT - Phase 09. Item data assets and the registry built from them. Rules: Rules/Items.h (tested without Unreal).
// AUTHORITY ROLE: data is loaded identically on server and client; the registry hash is checked when a client connects.
#pragma once
#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Rules/Items.h"
#include "UCItemDefinition.generated.h"
UENUM() enum class EUCItemKind : uint8 { Weapon, Ammo, Heal, Shield, Throwable, Material, Utility, KeyItem };
/** One item. Asset path /Game/UC/Items/DA_Item_<Name>. Primary asset type "Item"; ids are unique and never reused. */
UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCItemDefinition : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	UPROPERTY(EditAnywhere, Category = "Item", meta = (ClampMin = 1)) int32 ItemId = 0;
	UPROPERTY(EditAnywhere, Category = "Item") FText DisplayName;
	UPROPERTY(EditAnywhere, Category = "Item") FText Description;
	UPROPERTY(EditAnywhere, Category = "Item") EUCItemKind Kind = EUCItemKind::Utility;
	UPROPERTY(EditAnywhere, Category = "Item", meta = (ClampMin = 1, ClampMax = 9999)) int32 MaxStack = 1;
	UPROPERTY(EditAnywhere, Category = "Item") TSoftObjectPtr<UTexture2D> Icon;
	UPROPERTY(EditAnywhere, Category = "Item") TSoftObjectPtr<UStaticMesh> WorldMesh;
	virtual FPrimaryAssetId GetPrimaryAssetId() const override { return FPrimaryAssetId(TEXT("Item"), GetFName()); }
#if WITH_EDITOR
	virtual EDataValidationResult IsDataValid(class FDataValidationContext& Context) const override;
#endif
};
/** All items, validated once at start. Duplicate ids and bad rows are logged and skipped, never silently merged. */
UCLASS()
class UNIQUECOMBAT_API UUCItemRegistrySubsystem : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	const UUCItemDefinition* GetItem(int32 ItemId) const;
	uint16 NetIndex(int32 ItemId) const { return Rules.NetIndex(ItemId); }
	int32 IdFromNetIndex(uint16 Index) const { return Rules.IdOf(Index); }
	/** Hex SHA-256 over every item's id, name, kind and stack. A client sends it as ?ItemHash= and the server compares. */
	FString Hash() const { return UTF8_TO_TCHAR(Rules.Hash().c_str()); }
	bool AcceptsClient(const FString& ClientHash) const { return Rules.AcceptsClient(TCHAR_TO_UTF8(*ClientHash)); }
	const UCRules::FItemRegistry& GetRules() const { return Rules; }
private:
	UCRules::FItemRegistry Rules;
	UPROPERTY(Transient) TMap<int32, TObjectPtr<const UUCItemDefinition>> ById;
};
