#include "Inventory/UCItemRegistry.h"
#include "Rules/WeaponTable.h"
#include <tuple>
#define LOCTEXT_NAMESPACE "UCItems"
static constexpr int32 FirstAmmoItem = 60;   // 61 light ... 65 rockets
static TMap<int32, FUCItemDef> BuildItems()
{
	TMap<int32, FUCItemDef> M;
	static constexpr EUCWeaponClass Look[] = {EUCWeaponClass::Rifle, EUCWeaponClass::SMG, EUCWeaponClass::Shotgun, EUCWeaponClass::Sniper, EUCWeaponClass::Rifle, EUCWeaponClass::Pistol, EUCWeaponClass::LMG, EUCWeaponClass::Launcher};
	const auto Name = [](const char* N) { return FText::FromString(UTF8_TO_TCHAR(N)); };   // proper names, not translated
	for (const UCRules::FWeaponRow& W : UCRules::WeaponTable())
	{
		FUCItemDef D; D.Id = W.Id; D.Name = Name(W.Name); D.Gun = W.Class; D.Class = Look[static_cast<int32>(W.Class)]; D.Ammo = static_cast<EUCAmmo>(W.Ammo); D.Weapon = W.Stats; D.EquipSeconds = W.Stats.EquipSeconds;
		M.Add(D.Id, D);
	}
	for (const UCRules::FMelee& W : UCRules::MeleeWeapons())
	{
		FUCItemDef D; D.Id = W.Id; D.Name = Name(W.Name); D.Type = W.Id == UCItems::HarvestToolId ? EUCItemType::HarvestTool : EUCItemType::Melee; D.Class = W.Id == UCItems::HarvestToolId ? EUCWeaponClass::Pickaxe : EUCWeaponClass::Melee; D.Melee = &W;
		D.Weapon.BaseSpreadDeg = D.Weapon.MaxSpreadDeg = 0.f; M.Add(D.Id, D);
	}
	for (const UCRules::FThrowable& T : UCRules::Throwables()) { FUCItemDef D; D.Id = T.Id; D.Name = Name(T.Name); D.Type = EUCItemType::Throwable; D.Class = EUCWeaponClass::Throwable; D.Throw = &T; D.MaxStack = T.Stack; M.Add(D.Id, D); }
	const FText Ammo[] = {FText(), LOCTEXT("Light", "Light ammunition"), LOCTEXT("Medium", "Medium ammunition"), LOCTEXT("Heavy", "Heavy ammunition"), LOCTEXT("Shells", "Shells"), LOCTEXT("Rockets", "Rockets")};
	for (int32 i = 1; i < static_cast<int32>(EUCAmmo::Count); ++i) { FUCItemDef D; D.Id = FirstAmmoItem + i; D.Name = Ammo[i]; D.Type = EUCItemType::Ammo; D.Ammo = static_cast<EUCAmmo>(i); D.MaxStack = UCRules::AmmoCap(static_cast<UCRules::EAmmo>(i)); M.Add(D.Id, D); }
	FUCItemDef H; H.Id = 30; H.Name = LOCTEXT("Heal", "Field Dressing"); H.Type = EUCItemType::Heal; H.MaxStack = 10; H.UseSeconds = 3.f; H.Restore = 20.f; H.RestoreCap = 75.f; M.Add(30, H);
	FUCItemDef S; S.Id = 31; S.Name = LOCTEXT("Shield", "Aurelia Tonic"); S.Type = EUCItemType::Shield; S.MaxStack = 4; S.UseSeconds = 2.5f; S.Restore = 35.f; S.RestoreCap = 100.f; M.Add(31, S);
	return M;
}
const FUCItemDef* UCItems::Find(int32 Id) { static const TMap<int32, FUCItemDef> Items = BuildItems(); return Items.Find(Id); }
int32 UCItems::AmmoItem(EUCAmmo Type) { return FirstAmmoItem + static_cast<int32>(Type); }
const std::vector<UCRules::FLootEntry>& UCItems::DefaultLoot()
{
	static const std::vector<UCRules::FLootEntry> T = []
	{
		std::vector<UCRules::FLootEntry> V;
		// Each step up in rarity is less than half as likely.
		const auto Add = [&V](int32 Id, int32 From, float Weight) { for (int32 r = From; r < static_cast<int32>(UCRules::ERarity::Count); ++r, Weight *= 0.42f) V.push_back({Id, Weight, static_cast<UCRules::ERarity>(r)}); };
		for (const UCRules::FWeaponRow& W : UCRules::WeaponTable()) Add(W.Id, W.MinRarity, W.LootWeight);
		for (const UCRules::FMelee& W : UCRules::MeleeWeapons()) if (W.LootWeight > 0.f) Add(W.Id, W.MinRarity, W.LootWeight);
		for (const UCRules::FThrowable& W : UCRules::Throwables()) V.push_back({W.Id, W.LootWeight * 2.f, UCRules::ERarity::Common, 1, FMath::Min(3, W.Stack)});
		V.push_back({30, 34, UCRules::ERarity::Common, 2, 4}); V.push_back({31, 30, UCRules::ERarity::Uncommon, 1, 2});
		for (const auto& [Type, Weight, Min, Max] : {std::tuple<EUCAmmo, float, int32, int32>{EUCAmmo::Light, 14, 24, 48}, {EUCAmmo::Medium, 14, 20, 40}, {EUCAmmo::Heavy, 8, 6, 12}, {EUCAmmo::Shells, 8, 6, 12}, {EUCAmmo::Rockets, 2, 1, 3}}) V.push_back({AmmoItem(Type), Weight, UCRules::ERarity::Common, Min, Max});
		return V;
	}();
	return T;
}
FLinearColor UCItems::RarityColor(UCRules::ERarity R)
{
	static const FLinearColor C[] = {{.65f,.68f,.7f}, {.2f,.75f,.45f}, {.15f,.5f,.95f}, {.75f,.25f,.7f}, {.95f,.6f,.1f}};
	return C[FMath::Clamp(static_cast<int32>(R), 0, 4)];
}
#undef LOCTEXT_NAMESPACE
