// UNIQUE COMBAT - Phase 25. TEST ONLY. Spawned by ?TestBots=N, never in Shipping, always labelled "TEST BOT".
#pragma once
#include "CoreMinimal.h"
#include "AIController.h"
#include "UCTestBot.generated.h"
UCLASS()
class UNIQUECOMBAT_API AUCTestBot : public AAIController
{
	GENERATED_BODY()
public:
	AUCTestBot();
	virtual void Tick(float Dt) override;
	virtual void OnPossess(APawn* P) override;
private:
	double NextThink = 0.0, LeaveAt = -1.0, NextShot = 0.0;
	FVector Goal = FVector::ZeroVector;
	TWeakObjectPtr<APawn> Enemy;
	uint16 Shots = 0;
};
