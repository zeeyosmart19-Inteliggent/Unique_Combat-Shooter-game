// UNIQUE COMBAT - Phase 08. Everything that flies: grenades, canisters, mines, charges, rockets, bolts.
// AUTHORITY ROLE: the SERVER flies it and decides where and when it bursts. Clients fly the same arc from the same start (Rules/Explosive.h) and get the burst by replication.
#pragma once
#include "CoreMinimal.h"
#include "Engine/NetSerialization.h"
#include "GameFramework/Actor.h"
#include "Rules/Explosive.h"
#include "UCThrown.generated.h"
class UStaticMeshComponent; class AUCCharacter;
USTRUCT()
struct FUCThrowStart
{
	GENERATED_BODY()
	/** A throwable, or the weapon that fired. */
	UPROPERTY() int32 Item = 0;
	UPROPERTY() FVector_NetQuantize10 At;
	UPROPERTY() FVector_NetQuantize10 Velocity;
	/** Server clock. */
	UPROPERTY() double Time = 0.0;
	UPROPERTY() float Fuse = 0.f;
	UPROPERTY() uint16 Shot = 0;
	UPROPERTY() uint8 Rarity = 0;
};
/** Flying, lying or stuck, armed, burst. */
enum class EUCThrown : uint8 { Flying, Resting, Armed, Burst };
USTRUCT()
struct FUCThrowState
{
	GENERATED_BODY()
	UPROPERTY() uint8 Stage = 0;
	UPROPERTY() FVector_NetQuantize10 At;
};
UCLASS()
class UNIQUECOMBAT_API AUCThrown : public AActor
{
	GENERATED_BODY()
public:
	AUCThrown();
	/** SERVER, or the owning client for a local picture that bridges the trip to the server (bPicture). */
	static AUCThrown* Launch(UWorld& World, AUCCharacter& By, const FUCThrowStart& Start, bool bPicture);
	/** Smoke between two points. Aim assist and test bots ask; bullets pass. */
	static bool IsSmoked(const UWorld* World, const FVector& A, const FVector& B);
	/** SERVER. The owner of remote charges calls. */
	void Detonate();
	const FUCThrowStart& GetStart() const { return Start; }
	EUCThrown GetStage() const { return static_cast<EUCThrown>(State.Stage); }
	virtual void BeginPlay() override;
	virtual void Tick(float Dt) override;
	virtual float TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	void Fly(double Until);
	/** SERVER. */
	void HitSomething(const FHitResult& Hit);
	void SetStage(EUCThrown Stage);
	void Burst();
	void Watch();
	void ShowBurst();
	double Clock() const;
	const struct FUCItemDef* Def() const;
	UPROPERTY(ReplicatedUsing=OnRep_Start) FUCThrowStart Start;
	UPROPERTY(ReplicatedUsing=OnRep_State) FUCThrowState State;
	UFUNCTION() void OnRep_Start();
	UFUNCTION() void OnRep_State();
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Mesh;
	TWeakObjectPtr<AController> By;
	UCRules::FFlight Flight;
	UCRules::FVec3 Pos, Vel;
	FVector Shift = FVector::ZeroVector;   // from the local picture to the real one, fading
	double FlownTo = 0.0, StageAt = 0.0, NextWatch = 0.0;
	bool bPicture = false, bShown = false;
};
