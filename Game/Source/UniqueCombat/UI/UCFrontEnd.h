// UNIQUE COMBAT - Phase 16. Front-end state that lives for the whole session: player settings, notifications, purchase flow, optimistic equips, device tier.
// AUTHORITY ROLE: CLIENT only. All decisions are in Rules/Settings.h and Rules/UiFlow.h (tested); widgets read this subsystem and never keep their own copy of a value.
#pragma once
#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Rules/Settings.h"
#include "Rules/UiFlow.h"
#include "Rules/Perf.h"
#include "UCFrontEnd.generated.h"
DECLARE_MULTICAST_DELEGATE(FUCFrontEndChanged);
UCLASS()
class UNIQUECOMBAT_API UUCFrontEnd : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	virtual void Deinitialize() override;
	/** Changes a setting. The stored value is clamped; the return value is what was really stored. Display settings wait for ApplyDisplay. */
	double SetSetting(const FString& Id, double Value);
	double GetSetting(const FString& Id) const;
	/** Applies display changes and starts the 15 second revert timer. */
	void ApplyDisplay();
	void ConfirmDisplay();
	void SaveSettings();
	/** Called every frame by the front-end widget so the revert countdown runs. */
	void Tick(double Now);
	UCRules::EDeviceTier GetTier() const { return Tier; }
	UCRules::FSettings Settings;
	UCRules::FDisplayRevert Revert;
	UCRules::FNotifications Notices;
	UCRules::FPurchaseFlow Purchase;
	UCRules::FOptimisticEquip Equips;
	UCRules::FQueueWatch Queue;
	FUCFrontEndChanged OnChanged;
private:
	void ApplyLive();
	UCRules::EDeviceTier Tier = UCRules::EDeviceTier::PcLow;
};
