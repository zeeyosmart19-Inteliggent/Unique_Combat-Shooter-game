// UNIQUE COMBAT - Phases 13, 15, 17. Match loop: warmup, airship, storm, placement. SERVER decides everything.
#pragma once
#include "CoreMinimal.h"
#include "Core/UCClasses.h"
#include "GameFramework/Actor.h"
#include "Rules/Match.h"
#include "Rules/Spectate.h"
#include "UCMatch.generated.h"
class UStaticMeshComponent;

USTRUCT()
struct FUCStorm
{
	GENERATED_BODY()
	UPROPERTY() FVector2D From = FVector2D::ZeroVector;
	UPROPERTY() double FromR = 160000.0;
	UPROPERTY() FVector2D To = FVector2D::ZeroVector;
	UPROPERTY() double ToR = 160000.0;
	UPROPERTY() double ShrinkStart = 0.0;
	UPROPERTY() double ShrinkEnd = 0.0;
	UPROPERTY() float Dps = 0.f;
	UPROPERTY() int32 Phase = -1;
	UCRules::FCircle At(double ServerTime) const
	{
		const double T = ShrinkEnd > ShrinkStart ? (ServerTime - ShrinkStart) / (ShrinkEnd - ShrinkStart) : 0.0;
		return UCRules::LerpCircle({From.X, From.Y, FromR}, {To.X, To.Y, ToR}, T);
	}
};

UCLASS()
class UNIQUECOMBAT_API AUCMatchGameState : public AUCGameState
{
	GENERATED_BODY()
public:
	UPROPERTY(Replicated) uint8 State = 0;            // UCRules::EMatchState
	UPROPERTY(Replicated) double StateEndTime = 0.0;  // server world time, 0 = open-ended
	UPROPERTY(Replicated) int32 PlayersAlive = 0;
	UPROPERTY(Replicated) int32 WinnerTeam = INDEX_NONE;
	UPROPERTY(Replicated) bool bHasTestBots = false;  // shown on the HUD: bots are never passed off as people
	UPROPERTY(Replicated) FUCStorm Storm;
	UCRules::EMatchState GetState() const { return static_cast<UCRules::EMatchState>(State); }
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
};

/** The Skybarge. Position is a pure function of server time, so it needs no movement replication. */
UCLASS()
class UNIQUECOMBAT_API AUCAirship : public AActor
{
	GENERATED_BODY()
public:
	AUCAirship();
	UPROPERTY(Replicated) FVector Start = FVector::ZeroVector;
	UPROPERTY(Replicated) FVector End = FVector::ZeroVector;
	UPROPERTY(Replicated) double StartTime = 0.0;
	UPROPERTY(Replicated) float Duration = 45.f;
	virtual void Tick(float Dt) override;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
private:
	UPROPERTY(VisibleAnywhere) TObjectPtr<UStaticMeshComponent> Mesh;
};

/** 12 bytes: one killcam frame. */
USTRUCT()
struct FUCViewFrame
{
	GENERATED_BODY()
	UPROPERTY() FVector_NetQuantize Eye;
	/** Hundredths of a second before the elimination. */
	UPROPERTY() uint16 Age = 0;
	UPROPERTY() uint16 Yaw = 0;
	UPROPERTY() uint16 Pitch = 0;
};

UCLASS()
class UNIQUECOMBAT_API AUCMatchPlayerController : public AUCPlayerController
{
	GENERATED_BODY()
public:
	UFUNCTION(Server, Reliable) void ServerLeaveAirship();
	UCRules::FTokenBucket AirshipLimit{2, 0.5};
	AUCMatchPlayerController();
	/** Eliminated players: watch the next or previous player. The server allows teammates only while one of them lives. */
	UFUNCTION(Server, Reliable) void ServerSpectate(int8 Way);
	/** The view of the player who eliminated you, last five seconds. Only sent when the match was started with ?KillCam=1. */
	UFUNCTION(Client, Reliable) void ClientKillcam(const TArray<FUCViewFrame>& Frames);
	/** Set by the server for matches started with ?FreeCam=1, or with developer commands on. */
	UPROPERTY(Replicated) bool bFreeCamAllowed = false;
	UPROPERTY(VisibleAnywhere, Category="UC") TObjectPtr<class UUCMarkerComponent> Markers;
	bool IsSpectating() const { return bSpectating; }
	/** SERVER. Someone this player watched is gone, or nothing is being watched. */
	void RefreshSpectate(int8 Way, APawn* Killer);
	class AUCCameraManager* GetCam() const;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
	virtual void SetupInputComponent() override;
	virtual void PlayerTick(float Dt) override;
private:
	void LeavePressed();
	bool bSpectating = false;
	void CycleView(int32 Way);
	TWeakObjectPtr<APawn> LastKiller;
	UCRules::FTokenBucket SpectateLimit{5, 5};
};

/** URL options: ?TeamSize=1|2|4 ?MinPlayers=N ?TestBots=N (bots are compiled out of Shipping builds). */
UCLASS()
class UNIQUECOMBAT_API AUCMatchGameMode : public AUCGameModeBase
{
	GENERATED_BODY()
public:
	AUCMatchGameMode();
	virtual void InitGame(const FString& Map, const FString& Options, FString& Error) override;
	virtual void PreLogin(const FString& Options, const FString& Address, const FUniqueNetIdRepl& Id, FString& Error) override;
	/** SERVER. True when the client's ?ItemHash= equals this server's item registry hash (Phase 09). Servers with no item assets accept everyone. */
	bool CheckItemHash(const FString& Options) const;
	virtual void HandleStartingNewPlayer_Implementation(APlayerController* PC) override;
	virtual void FinishRestartPlayer(AController* C, const FRotator& R) override;
	virtual void Logout(AController* C) override;
	virtual void BeginPlay() override;
	void LeaveAirship(AController* C);
	// Developer commands; empty in Shipping.
	bool DevSetStormPhase(int32 Phase);
	bool DevSkipPhase();
	void DevSpawnCrowd(int32 Count, const FVector& Near);
	/** Fired once at match end with each player's placement already set. Online listens and reports results. */
	FSimpleMulticastDelegate OnMatchEnded;
protected:
	int32 TeamSize = 1, MinPlayers = 2, TestBots = 0, TeamsAtStart = 0;
	double MatchStart = 0.0;
	/** From ?MatchId= or the first join ticket. Only used for reports and statistics. */
	FString MatchId;
	void RecordEnd(bool bCompleted);
private:
	void Step();                     // once per second
	void Enter(UCRules::EMatchState S, float Seconds);
	void BeginAirship();
	void NextStormPhase(double Now);
	void StormDamage(double Now);
	void RecordElimination(APawn* Victim);
	void RetireBody(APawn* Victim);
	bool bEndRecorded = false;
	void HandleEliminated(APawn* Victim, AController* Killer);
	void SendKillcam(APlayerController* Victim, const APawn* Killer);
	void RecordViews();
	TMap<TWeakObjectPtr<APawn>, UCRules::FViewRecorder> Views;
	FTimerHandle ViewTimer;
	bool bKillcam = false, bFreeCam = false;
	void MarkOut(AController* C);
	void SpawnWarmupPawn(AController* C);
	void RespawnWarmup(TWeakObjectPtr<AController> C);
	void SpawnTestBots();
	AUCMatchGameState* GS() const { return GetGameState<AUCMatchGameState>(); }
	double Now() const;
	UPROPERTY() TObjectPtr<AUCAirship> Airship;
	UPROPERTY() TSet<TObjectPtr<AController>> Aboard;
	UCRules::FPlacementTracker Tracker;
	FTimerHandle StepTimer;
};
