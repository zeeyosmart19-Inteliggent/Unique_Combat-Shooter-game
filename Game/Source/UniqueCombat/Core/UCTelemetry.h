// UNIQUE COMBAT - Telemetry and crash breadcrumbs.
// AUTHORITY ROLE: none. Runs on clients and servers, never affects gameplay, and sends only catalogued fields.
#pragma once
#include "CoreMinimal.h"
#include "Containers/Ticker.h"
#include "Misc/OutputDevice.h"
#include "Subsystems/GameInstanceSubsystem.h"
#include "UCTelemetry.generated.h"
class FJsonObject;

/** Keeps the last project warnings and errors, cleaned, in the crash report. */
class FUCBreadcrumbs : public FOutputDevice
{
public:
	virtual void Serialize(const TCHAR* Text, ELogVerbosity::Type Verbosity, const FName& Category) override;
	virtual bool CanBeUsedOnAnyThread() const override { return true; }
private:
	static constexpr int32 Max = 20;
	FCriticalSection Lock;
	TArray<FString> Lines;
};

UCLASS()
class UNIQUECOMBAT_API UUCTelemetrySubsystem : public UGameInstanceSubsystem
{
	GENERATED_BODY()
public:
	/** Unknown events, unknown fields and anything that looks personal are dropped. Values are typed by the catalogue. */
	UFUNCTION(BlueprintCallable, Category="UC|Telemetry") void RecordEvent(FName Name, const TMap<FString, FString>& Fields);
	/** Shortcut for any object with a world. Safe when the subsystem does not exist. */
	static void Record(const UObject* Context, FName Name, const TMap<FString, FString>& Fields);
	/** Saves the player's choice. Refusing also deletes everything waiting to be sent. */
	UFUNCTION(BlueprintCallable, Category="UC|Telemetry") void SetAllowed(bool bAllow);
	UFUNCTION(BlueprintPure, Category="UC|Telemetry") bool IsAllowed() const;
	/** True until the player has answered the privacy question. */
	UFUNCTION(BlueprintPure, Category="UC|Telemetry") bool NeedsConsent() const;
	/** Builds the JSON for one event, or null when it must not be sent. Static so tests can check exactly what leaves. */
	static TSharedPtr<FJsonObject> BuildEvent(FName Name, const TMap<FString, FString>& Fields, const FString& Session, int64 UnixMs);
	void Flush();
	virtual void Initialize(FSubsystemCollectionBase& Collection) override;
	virtual void Deinitialize() override;
private:
	bool Tick(float Dt);
	void SamplePerformance(float Dt);
	void CheckLastRun();
	void WriteRunMarker() const;
	static constexpr int32 MaxQueued = 500, MaxBatch = 100;
	TArray<TSharedPtr<FJsonObject>> Queue;
	TArray<float> FrameMs;
	FString Url, SessionId;
	FTSTicker::FDelegateHandle TickHandle;
	FUCBreadcrumbs Breadcrumbs;
	double StartedAt = 0.0, NextFlush = 0.0, NextPerf = 0.0;
	int32 Failures = 0;
	bool bRequireConsent = true, bSending = false;
};
