// UNIQUE COMBAT - created by ZEEYO. Phase 03.
// AUTHORITY ROLE: SERVER authoritative pawn; owning client predicts movement.
// Input handlers only express INTENT (flags/axes). Outcomes (speed, slide, damage) are decided by shared
// movement rules on the server.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "Character/UCMovementTuning.h"
#include "Rules/Input.h"
#include "Rules/Net.h"
#include "UCCharacter.generated.h"

class UUCInputConfig;
class UUCCharacterMovementComponent;
class UUCTraversalTuning;
class UUCCameraRig;
class UUCActionComponent;
class UUCSpringArm;
class UCameraComponent;
struct FInputActionValue;

DECLARE_MULTICAST_DELEGATE_TwoParams(FUCOnLanded, float /*ImpactSpeed*/, EUCLandingKind);
DECLARE_MULTICAST_DELEGATE_OneParam(FUCOnMoveFlag, bool /*bStarted*/);

/** What can interrupt a sprint. Each one has a switch in UUCMovementTuning. */
enum class EUCSprintStop : uint8 { Fire, Aim, Reload };

UCLASS()
class UNIQUECOMBAT_API AUCCharacter : public ACharacter
{
	GENERATED_BODY()
public:
	AUCCharacter(const FObjectInitializer& OI);

	UPROPERTY(EditDefaultsOnly, Category="UC|Movement") TObjectPtr<UUCMovementTuning> Tuning;
	UPROPERTY(EditDefaultsOnly, Category="UC|Input") TObjectPtr<UUCInputConfig> InputConfig;

	UPROPERTY(EditDefaultsOnly, Category="UC|Movement") TObjectPtr<UUCTraversalTuning> TraversalTuning;

	UPROPERTY(VisibleAnywhere, Category="UC|Camera") TObjectPtr<UUCSpringArm> SpringArm;
	UPROPERTY(VisibleAnywhere, Category="UC|Camera") TObjectPtr<UCameraComponent> FollowCamera;
	UPROPERTY(VisibleAnywhere, Category="UC|Camera") TObjectPtr<UUCCameraRig> CameraRig;

	/** Replicated actions, hits and eliminations, and the held item's look. */
	UPROPERTY(VisibleAnywhere, Category="UC|Animation") TObjectPtr<UUCActionComponent> Actions;
	UPROPERTY(VisibleAnywhere, Category="UC|Movement") TObjectPtr<class UUCTraversalEffects> TraversalEffects;
	/** A glider cosmetic is loaded, so the stand-in wing stays hidden. */
	virtual bool HasGliderMesh() const { return false; }
	/** World-space movement input, 0 to 1. For other players it comes from replication. */
	FVector GetMoveInput() const;

	/** Settings (Phase 16 will feed these from saved options). */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="UC|Input") float LookSensitivity = 1.f;
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="UC|Input") float AdsSensitivityMultiplier = 0.7f;

	/** Turns stick or touch input into a small, bounded correction toward the assist target. Returns the look-speed factor. */
	float ApplyAimAssist(float StickLength, float Dt);
	UUCCharacterMovementComponent* GetUCMovement() const { return UCMovement; }

	/** The server sets it from the movement flags, so aiming, its slower walk and its tighter spread can never be split by a modified client. */
	UPROPERTY(ReplicatedUsing=OnRep_Aiming, BlueprintReadOnly, Category="UC|Aim") bool bIsAiming = false;
	UFUNCTION() void OnRep_Aiming();
	bool CanAim() const;

	/** The vehicle this character sits in. SERVER sets it through AUCVehicle. */
	class AUCVehicle* GetRide() const { return Ride; }
	int32 GetSeat() const { return Seat; }
	void SetRide(AUCVehicle* Vehicle, int32 InSeat);
	UFUNCTION(Server, Reliable) void ServerLeaveVehicle();
	UFUNCTION(Server, Reliable) void ServerChangeSeat(uint8 To);
	UCRules::FTokenBucket SeatLimit{4, 1};
	virtual void EndPlay(const EEndPlayReason::Type Reason) override;

	/** SERVER. Slows to a crawl and stops shooting. Never longer than two seconds, and never twice in a row: half a second of freedom in between. */
	void Stun(float Seconds, float SpeedScale);
	bool IsStunned() const;
	/** Bright flash in this player's eyes. */
	UFUNCTION(Client, Reliable) void ClientFlash(float Strength, float Seconds);
	/** OWNER. Degrees of slow drift through a sniper scope. The view itself moves, so the shot goes where the cross is. */
	void SetScopeSway(float Amount) { SwayGoal = Amount; }
	double FlashUntil = -1.0; float FlashStrength = 0.f, FlashSeconds = 1.f;

	/** Cosmetic events for animation, audio and dust. They fire on every machine, including for other players' characters. */
	FUCOnLanded OnLandedImpact;
	FUCOnMoveFlag OnSprintChanged;
	FUCOnMoveFlag OnSlideChanged;
	FUCOnMoveFlag OnCrouchChanged;

	/** Call on the owner and the server when the player fires, aims or reloads. */
	void StopSprint(EUCSprintStop Why, float Seconds);
	virtual void OnJumped_Implementation() override;
	virtual void OnStartCrouch(float HalfHeightAdjust, float ScaledHalfHeightAdjust) override;
	virtual void OnEndCrouch(float HalfHeightAdjust, float ScaledHalfHeightAdjust) override;
	/** Height still to blend after a crouch change. The view starts at the old height and settles in CrouchBlendTime. */
	float GetCrouchBlend() const { return CrouchBlend; }

	/** Called by the movement component. Applies fall damage on the SERVER only. */
	void HandleLandedImpact(float ImpactSpeed, const FHitResult& Hit);

	EUCLandingKind ClassifyLanding(float ImpactSpeed) const;

	virtual bool CanJumpInternal_Implementation() const override;
	virtual void PostInitializeComponents() override;
	virtual void BeginPlay() override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

protected:
	void InputMove(const FInputActionValue& V);
	void InputMoveKey(const FInputActionValue& V, int32 Way);   // 0 forward, 1 back, 2 left, 3 right
	void InputSwim(const FInputActionValue& V, float Up);
	/** bStick: gamepad. Only sticks and touch get aim assistance. */
	void InputLook(const FInputActionValue& V, bool bStick);
	void InputSwimEnd() { StopJumping(); }
	void InputJumpStarted();
	void InputJumpCompleted();
	void InputSprintStarted();
	void InputSprintCompleted();
	void InputCrouchStarted();
	void InputCrouchCompleted();
	void InputAimStarted();
	void InputAimCompleted();
	void InputSwapShoulder();
	void InputDeployStarted();
	void InputDeployCompleted();

private:
	/** Server clock. */
	UPROPERTY(Replicated) double StunEnds = -1.0;
	UPROPERTY(Replicated) float StunScale = 1.f;
	UPROPERTY(ReplicatedUsing=OnRep_Ride) TObjectPtr<AUCVehicle> Ride;
	UPROPERTY(ReplicatedUsing=OnRep_Ride) uint8 Seat = 0;
	UFUNCTION() void OnRep_Ride();
	void TickDriving();
	double ServerClock() const;
	bool bRideContext = false;
	float SwayGoal = 0.f, SwayAmount = 0.f; FVector2D SwayWas = FVector2D::ZeroVector;
	void TickOwnerInput(float Dt);
	/** Nearest visible enemy to the crosshair, refreshed ten times a second. */
	void RefreshAssistTarget();
	TWeakObjectPtr<AUCCharacter> AssistTarget;
	double NextAssist = 0.0;
	void TickMoveEvents();
	void ReleaseCrouch();
	/** UCRules::PackMoveBits. For other players' screens only. */
	UPROPERTY(ReplicatedUsing=OnRep_MoveBits) uint8 MoveBits = 0;
	UFUNCTION() void OnRep_MoveBits();
	/** Landing class in the low two bits, a counter above, so equal landings still arrive. */
	UPROPERTY(ReplicatedUsing=OnRep_Landing) uint8 LandingEvent = 0;
	UFUNCTION() void OnRep_Landing();
	UPROPERTY() TObjectPtr<UUCCharacterMovementComponent> UCMovement;
	UCRules::FInputBuffer JumpBuffer, SlideBuffer;
	UCRules::FHoldToggle SprintHeld, CrouchHeld, AimHeld;
	bool bJumpHeld = false, bWasSprinting = false, bWasSliding = false;
	float CrouchBlend = 0.f, CrouchBlendSpeed = 0.f;
};
