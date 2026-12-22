// UNIQUE COMBAT - Phase 05. Views that are not the own character: spectating and the killcam.
// AUTHORITY ROLE: CLIENT-ONLY presentation. The server already chose the view target, and with it what this player receives.
#pragma once
#include "CoreMinimal.h"
#include "Camera/PlayerCameraManager.h"
#include "Rules/Spectate.h"
#include "UCCameraManager.generated.h"
UCLASS()
class UNIQUECOMBAT_API AUCCameraManager : public APlayerCameraManager
{
	GENERATED_BODY()
public:
	UCRules::ESpectate Mode = UCRules::ESpectate::Follow;
	/** Plays these frames, then returns to Mode. */
	void PlayKillcam(std::vector<UCRules::FViewFrame>&& Frames);
	bool IsKillcam() const { return !Replay.empty(); }
	void SkipKillcam() { Replay.clear(); }
protected:
	virtual void UpdateViewTarget(FTViewTarget& OutVT, float DeltaTime) override;
private:
	std::vector<UCRules::FViewFrame> Replay;
	double ReplayStart = 0.0;
	FVector FreeAt = FVector::ZeroVector;
	bool bFreeSet = false;
};
