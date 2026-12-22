// UNIQUE COMBAT - Phase 14. Prometheus text endpoint on dedicated servers: GET /metrics on port UC_METRICS_PORT (default 9102, bound to localhost unless UC_METRICS_BIND is set).
// AUTHORITY ROLE: SERVER only. Never started in clients or in the editor.
#pragma once
#include "CoreMinimal.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "Rules/NetPlan.h"
#include "UCNetMetrics.generated.h"
UCLASS()
class UNIQUECOMBAT_API UUCNetMetrics : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	virtual void Deinitialize() override;
	/** Hits applied and results sent are counted by the systems that do them. */
	void Count(const FString& Name, double Delta = 1.0);
	FString Render() const;
private:
	TMap<FString, double> Counters;
	TSharedPtr<class IHttpRouter> Router; FHttpRouteHandle Route;
};
