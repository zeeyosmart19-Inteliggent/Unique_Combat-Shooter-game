// UNIQUE COMBAT - Phase 07. Cars, quad and boat.
// AUTHORITY ROLE: the driver sends inputs and predicts with Rules/Vehicle.h. The SERVER runs the same rules and its position counts. Seats, damage and exits: server only.
#pragma once
#include "CoreMinimal.h"
#include "Core/UCInteractable.h"
#include "Engine/NetSerialization.h"
#include "GameFramework/Pawn.h"
#include "Rules/Vehicle.h"
#include "UCVehicle.generated.h"
class AUCCharacter; class UBoxComponent; class UStaticMeshComponent; class UAudioComponent;

USTRUCT()
struct FUCDriveMove
{
	GENERATED_BODY()
	UPROPERTY() uint32 Seq = 0;
	UPROPERTY() int8 Throttle = 0;
	UPROPERTY() int8 Steer = 0;
	UPROPERTY() bool bHandbrake = false;
	UCRules::FVehicleInput Unpack() const;
};
USTRUCT()
struct FUCDriveState
{
	GENERATED_BODY()
	UPROPERTY() FVector_NetQuantize100 At;
	UPROPERTY() FVector_NetQuantize100 Velocity;
	UPROPERTY() float Yaw = 0.f;
	UPROPERTY() uint32 Acked = 0;
};

UCLASS()
class UNIQUECOMBAT_API AUCVehicle : public APawn, public IUCInteractable
{
	GENERATED_BODY()
public:
	AUCVehicle();
	/** UCRules::EVehicle. Before FinishSpawning. */
	UPROPERTY(EditAnywhere, Replicated, Category="Vehicle") uint8 Kind = 0;
	UPROPERTY(Replicated, BlueprintReadOnly) float Health = 0.f;
	/** Seat 0 drives. */
	UPROPERTY(Replicated) TArray<TObjectPtr<AUCCharacter>> Seats;
	const UCRules::FVehicleTuning& Tuning() const { return UCRules::VehicleTuning(static_cast<UCRules::EVehicle>(Kind)); }

	/** OWNER. -1 to 1. */
	void SetInput(float InThrottle, float InSteer, bool bInHandbrake) { Throttle = InThrottle; Steer = InSteer; bHandbrake = bInHandbrake; }
	/** Last three moves every time: one lost packet changes nothing. */
	UFUNCTION(Server, Unreliable) void ServerDrive(const TArray<FUCDriveMove>& Moves);
	/** SERVER. */
	bool Enter(AUCCharacter& Who, int32 Wanted = -1);
	void Leave(AUCCharacter& Who, bool bForced);
	void ChangeSeat(AUCCharacter& Who, int32 To);
	FTransform SeatTransform(int32 Seat) const;

	virtual void ServerInteract(APawn* User) override;
	virtual FText GetPrompt() const override;
	virtual FVector GetInteractPoint() const override { return GetActorLocation() + FVector(0, 0, 60); }
	virtual float TakeDamage(float Damage, const FDamageEvent& Event, AController* By, AActor* Causer) override;
	virtual FVector GetVelocity() const override { return FVector(State.VX, State.VY, FallSpeed); }
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;
	virtual void Tick(float Dt) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	/** Shared by prediction, replay and server: rules, then a sweep against the world, then the height of the ground or water. */
	void Move(UCRules::FVehicleState& S, double& Z, const UCRules::FVehicleInput& In, bool bReplay);
	double SurfaceUnder(const FVector& At, bool& bHit, FVector* OutNormal = nullptr) const;
	void RunOver();
	void Publish();
	UPROPERTY(ReplicatedUsing=OnRep_Net) FUCDriveState Net;
	UFUNCTION() void OnRep_Net();
	UPROPERTY(VisibleAnywhere) TObjectPtr<UBoxComponent> Box;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Body;
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Cabin;
	UPROPERTY(Transient) TObjectPtr<UAudioComponent> Engine;
	UCRules::FVehicleState State;
	UCRules::FVehiclePrediction Prediction;
	UCRules::FTimeBank Bank;
	TMap<TWeakObjectPtr<AActor>, double> HitAgain;
	TWeakObjectPtr<AController> LastDriver;
	TArray<FUCDriveMove> Recent;
	double PosZ = 0.0, LastMove = -10.0, NextRam = 0.0, NextSmoke = 0.0;
	float Throttle = 0.f, Steer = 0.f, Pending = 0.f, FallSpeed = 0.f;
	uint32 Seq = 0, Acked = 0;
	bool bHandbrake = false, bGrounded = true, bGone = false;
	/** Error that a correction left, shown fading instead of jumping. */
	FVector Smooth = FVector::ZeroVector;
};
