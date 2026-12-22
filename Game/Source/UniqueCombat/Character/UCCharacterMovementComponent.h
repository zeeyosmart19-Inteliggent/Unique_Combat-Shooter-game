// UNIQUE COMBAT - created by ZEEYO. Phase 03.
// AUTHORITY ROLE: SERVER authoritative; OWNER CLIENT predicted (rewind-and-replay via saved moves).
// Sprint and Slide are sent as compressed move flags (intent). The server re-runs the SAME rules
// (CanSprint / slide start+exit conditions) in UpdateCharacterStateBeforeMovement, so a modified
// client cannot gain speed beyond what the shared rules allow.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/CharacterMovementReplication.h"
#include "Rules/Movement.h"
#include "UCCharacterMovementComponent.generated.h"

class UUCMovementTuning;
class UUCTraversalTuning;
class UUCCharacterMovementComponent;

/** Custom movement modes (MOVE_Custom sub-modes). Stored in CustomMovementMode, replicated by the engine. */
enum EUCCustomMove : uint8 { CMOVE_None = 0, CMOVE_Freefall = 1, CMOVE_Glide = 2, CMOVE_Mantle = 3, CMOVE_Ladder = 4, CMOVE_Swim = 5 };

/** A ledge move in progress. Sent with corrections, so a correction halfway continues instead of starting again. */
struct FUCLedgeMove { FVector Start = FVector::ZeroVector, End = FVector::ZeroVector; float Elapsed = 0.f, Seconds = 0.4f, ExitSpeed = 0.f; UCRules::ELedge Kind = UCRules::ELedge::None; };

class FSavedMove_UC : public FSavedMove_Character
{
public:
	typedef FSavedMove_Character Super;
	uint8 bSavedWantsToSprint : 1;
	uint8 bSavedWantsToSlide : 1;
	uint8 bSavedWantsToDeploy : 1;
	uint8 bSavedWantsToAim : 1;

	FSavedMove_UC() : bSavedWantsToSprint(0), bSavedWantsToSlide(0), bSavedWantsToDeploy(0), bSavedWantsToAim(0) {}
	virtual void Clear() override;
	virtual uint8 GetCompressedFlags() const override;
	virtual bool CanCombineWith(const FSavedMovePtr& NewMove, ACharacter* InCharacter, float MaxDelta) const override;
	virtual void SetMoveFor(ACharacter* C, float InDeltaTime, FVector const& NewAccel, FNetworkPredictionData_Client_Character& ClientData) override;
	virtual void PrepMoveFor(ACharacter* C) override;
};

class FNetworkPredictionData_Client_UC : public FNetworkPredictionData_Client_Character
{
public:
	typedef FNetworkPredictionData_Client_Character Super;
	FNetworkPredictionData_Client_UC(const UCharacterMovementComponent& ClientMovement) : Super(ClientMovement) {}
	virtual FSavedMovePtr AllocateNewMove() override;
};

/** Adds slide, air and landing timers to every server correction, so the client replays from the server's exact state. */
struct FUCMoveResponse : public FCharacterMoveResponseDataContainer
{
	using Super = FCharacterMoveResponseDataContainer;
	UCRules::FMoveState State;
	FUCLedgeMove Ledge;
	virtual void ServerFillResponseData(const UCharacterMovementComponent& Movement, const FClientAdjustment& Adjustment) override;
	virtual bool Serialize(UCharacterMovementComponent& Movement, FArchive& Ar, UPackageMap* Map) override;
};

UCLASS()
class UNIQUECOMBAT_API UUCCharacterMovementComponent : public UCharacterMovementComponent
{
	GENERATED_BODY()
public:
	UUCCharacterMovementComponent();

	/** Input intent flags (set by the character, replicated through the move flags). */
	bool bWantsToSprint = false;
	bool bWantsToSlide = false;
	/** Deploy-glider intent (held). Sent as FLAG_Custom_2. */
	bool bWantsToDeploy = false;
	/** Aim intent. Sent as FLAG_Custom_3, so aiming slows client and server in the same move. */
	bool bWantsToAim = false;

	/** Simulated state (derived identically on client and server; corrected together with position). */
	UCRules::FMoveState State;
	/** Other players' characters do not simulate this; the owner character fills it from replication. */
	void SetProxyState(bool bSprinting, bool bSliding) { bProxySprinting = bSprinting; State.Slide.bSliding = bSliding; }
	/** Firing, aiming or reloading. Call on the owner and the server. */
	void BlockSprint(float Seconds);
	bool IsSprintBlocked() const;
	/** Called from ACharacter::OnJumped on every machine that simulates the jump, replays included. */
	void NotifyJumped();
	UCRules::ELanding LastLanding = UCRules::ELanding::Soft;

	UPROPERTY(Transient) TObjectPtr<const UUCMovementTuning> Tuning;
	void SetTuning(const UUCMovementTuning* InTuning);
	/** Below 1 while held by a trap or a shock. Set by the character on both sides from one replicated time. */
	float StunScale = 1.f;

	UPROPERTY(Transient) TObjectPtr<const UUCTraversalTuning> TraversalTuning;
	void SetTraversalTuning(const UUCTraversalTuning* InTuning) { TraversalTuning = InTuning; }

	/** SERVER ONLY: put the character into freefall (called by the match system when leaving the airship, Phase 13). */
	void StartFreefall();
	bool IsFreefalling() const { return MovementMode == MOVE_Custom && CustomMovementMode == CMOVE_Freefall; }
	bool IsGliding() const { return MovementMode == MOVE_Custom && CustomMovementMode == CMOVE_Glide; }
	bool IsMantling() const { return MovementMode == MOVE_Custom && CustomMovementMode == CMOVE_Mantle; }
	bool IsOnLadder() const { return MovementMode == MOVE_Custom && CustomMovementMode == CMOVE_Ladder; }
	/** Our own swim mode. The engine one needs physics volumes, which cannot follow rivers. */
	bool IsInWater() const { return MovementMode == MOVE_Custom && CustomMovementMode == CMOVE_Swim; }
	/** Depth of the feet below the water surface. Negative when dry. Same answer on client and server. */
	double GetFeetDepth() const;
	bool IsHeadUnderwater() const { return IsInWater() && GetFeetDepth() > 170.0; }
	const FUCLedgeMove& GetLedge() const { return Ledge; }
	float GetGlideBank() const { return State.GlideBank; }
	/** Presentation: entering water at this speed, or leaving it (0). Every machine. */
	TMulticastDelegate<void(float /*ImpactSpeed*/)> OnWater;
	/** Distance to the ground below, or MaxTrace if none found. */
	float GetHeightAboveGround() const;

	UFUNCTION(BlueprintPure) bool IsSliding() const { return State.Slide.bSliding; }
	UFUNCTION(BlueprintPure) bool IsSprinting() const;
	bool CanSprint() const;

	bool IsWithinCoyoteTime() const;

	// --- CharacterMovementComponent overrides
	virtual float GetMaxSpeed() const override;
	virtual void UpdateFromCompressedFlags(uint8 Flags) override;
	virtual FNetworkPredictionData_Client* GetPredictionData_Client() const override;
	virtual void UpdateCharacterStateBeforeMovement(float DeltaSeconds) override;
	virtual void CalcVelocity(float DeltaTime, float Friction, bool bFluid, float BrakingDeceleration) override;
	virtual void UpdateCharacterStateAfterMovement(float DeltaSeconds) override;
	virtual float GetMaxAcceleration() const override;
	virtual float GetMaxBrakingDeceleration() const override;
	virtual FVector NewFallVelocity(const FVector& InitialVelocity, const FVector& Gravity, float DeltaTime) const override;
	virtual void ClientHandleMoveResponse(const FCharacterMoveResponseDataContainer& MoveResponse) override;
	virtual bool ClientUpdatePositionAfterServerUpdate() override;
	virtual void ProcessLanded(const FHitResult& Hit, float RemainingTime, int32 Iterations) override;
	virtual bool CanAttemptJump() const override;
	virtual void PhysCustom(float DeltaTime, int32 Iterations) override;

private:
	bool IsProxy() const;
	float SpeedFraction() const;
	FUCMoveResponse MoveResponse;
	UCRules::FMoveState ServerState;
	UCRules::FSprintBlock SprintBlock;
	bool bHasServerState = false;
	bool bProxySprinting = false;

	void UpdateTraversalState(float DeltaSeconds);
	void PhysAir(float DeltaTime, bool bFreefall);
	void PhysLedge(float DeltaTime);
	void PhysLadder(float DeltaTime);
	void PhysSwim(float DeltaTime);
	bool TryStartLedge(bool bAirborne);
	bool TryStartLadder();
	/** Nearest ladder this capsule can hold, found the same way on client and server. */
	const class AUCLadder* FindLadder(float Reach) const;
	FUCLedgeMove Ledge, ServerLedge;
	double LadderCooldownUntil = 0.0;
};
