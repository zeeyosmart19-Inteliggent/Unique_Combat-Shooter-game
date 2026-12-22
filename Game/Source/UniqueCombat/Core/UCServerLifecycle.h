// UNIQUE COMBAT - Dedicated server only. Health file for the container, and an orderly stop on SIGTERM.
#pragma once
#include "CoreMinimal.h"
#include "Containers/Ticker.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "UCServerLifecycle.generated.h"
UCLASS()
class UNIQUECOMBAT_API UUCServerLifecycle : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	/** Fired once while the world still exists. Listeners queue their last uploads; they are then given time to finish. */
	FSimpleMulticastDelegate OnStopping;
	virtual bool ShouldCreateSubsystem(UObject* Outer) const override { return IsRunningDedicatedServer(); }
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	virtual void Deinitialize() override;
private:
	bool Beat(float Dt);
	void Stop();
	FString HealthFile;
	FTSTicker::FDelegateHandle BeatHandle;
	bool bStopped = false;
};
