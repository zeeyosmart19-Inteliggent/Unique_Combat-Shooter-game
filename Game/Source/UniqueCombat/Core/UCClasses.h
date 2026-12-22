// UNIQUE COMBAT - created by ZEEYO. Phase 02 base classes.
// AUTHORITY ROLES are stated per class. See Docs/architecture/01_authority_model.md
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "GameFramework/GameStateBase.h"
#include "GameFramework/PlayerState.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/Character.h"
#include "GameFramework/HUD.h"
#include "Engine/GameInstance.h"
#include "Rules/Net.h"
#include "UCClasses.generated.h"
class UUCInputConfig;
enum class EUCInputContext : uint8;

/** Client+server. Holds session-wide services. */
UCLASS() class UNIQUECOMBAT_API UUCGameInstance : public UGameInstance { GENERATED_BODY() };

/** AUTHORITY: SERVER ONLY. Owns match state machine (Phase 13). */
UCLASS() class UNIQUECOMBAT_API AUCGameModeBase : public AGameModeBase
{
	GENERATED_BODY()
public:
	AUCGameModeBase();
};

/** AUTHORITY: SERVER writes, replicated to all. */
UCLASS()
class UNIQUECOMBAT_API AUCGameState : public AGameStateBase
{
	GENERATED_BODY()
public:
	AUCGameState();
	/** Work done per server frame in milliseconds (idle time excluded) and real frames per second. Updated once a second. */
	UPROPERTY(Replicated, BlueprintReadOnly) float ServerTickMs = 0.f;
	UPROPERTY(Replicated, BlueprintReadOnly) float ServerFps = 0.f;
	virtual void Tick(float Dt) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	double WorkSum = 0.0, TimeSum = 0.0;
	int32 Frames = 0;
};

/** AUTHORITY: SERVER writes, replicated. Persistent per-player data (stats, ASC in Phase 10). */
UCLASS()
class UNIQUECOMBAT_API AUCPlayerState : public APlayerState
{
	GENERATED_BODY()
public:
	UPROPERTY(Replicated, BlueprintReadOnly) int32 TeamId = INDEX_NONE;
	UPROPERTY(Replicated, BlueprintReadOnly) int32 Eliminations = 0;
	UPROPERTY(Replicated, BlueprintReadOnly) int32 Placement = 0;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
	/** SERVER ONLY, never replicated. Set from the join ticket. */
	FString BackendId;
	int32 Party = INDEX_NONE;
	double SecondsAlive = 0.0;
	/** SERVER ONLY. Face and body choices from the profile, hex text (Rules/Appearance.h). Applied to every pawn this player gets. */
	FString Appearance;
	/** True when both pawns belong to the same valid team. */
	static bool AreTeammates(const APawn* A, const APawn* B);
};

/** AUTHORITY: CLIENT-owned input; sends INTENT only to server. */
UCLASS()
class UNIQUECOMBAT_API AUCPlayerController : public APlayerController
{
	GENERATED_BODY()
public:
	/** Owning client only: the pawn may bring its own input config. */
	virtual void AcknowledgePossession(APawn* P) override;
	virtual void SetupInputComponent() override;
	virtual void PlayerTick(float Dt) override;

	/** Input contexts. Several may be active; higher ones take keys first, and UI and Spectator hide everything below. Each push needs one pop. */
	void PushInputContext(EUCInputContext Context);
	void PopInputContext(EUCInputContext Context);
	const UUCInputConfig* GetInputConfig() const;
	/** Aim-assist hook for sticks and touch: returns 0.2-1 to slow the camera near a target. Empty means no assistance. */
	TFunction<float()> AimAssistScale;
	/** Escape or Start, for the menu screens. */
	FSimpleMulticastDelegate OnMenuPressed;
	FSimpleMulticastDelegate OnMapPressed;
	bool bDebugOverlay = false;

	/** Developer commands. The server checks permission, rate and every argument. Empty in Shipping. */
	UFUNCTION(Server, Reliable) void ServerDevCommand(const FString& Line);
	/** Face choice on servers without a backend. With one, the profile from the join ticket counts and this is ignored. */
	UFUNCTION(Server, Reliable) void ServerSubmitAppearance(const FString& Hex);
	virtual void BeginPlay() override;
	/** SERVER. Fired when a valid face arrived; the game mode applies it. */
	FSimpleMulticastDelegate OnAppearance;
private:
	void RefreshInputContexts();
	TArray<EUCInputContext> PushedContexts;
	TArray<EUCInputContext> AppliedContexts;
	TSet<EUCInputContext> MovementContexts;
	UPROPERTY(Transient) TObjectPtr<const UUCInputConfig> AppliedConfig;
	UCRules::FTokenBucket DevLimit{10, 10};
	UCRules::FTokenBucket LookLimit{3, 0.2};
};

/** AUTHORITY: CLIENT only (cosmetic UI). Never spawned on dedicated server. */
UCLASS() class UNIQUECOMBAT_API AUCHUD : public AHUD { GENERATED_BODY() };
