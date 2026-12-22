#include "Match/UCMatch.h"
#include "Inventory/UCItemDefinition.h"
#include "Character/UCCharacter.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Combat/UCHealthComponent.h"
#include "Character/UCInputConfig.h"
#include "Camera/UCCameraManager.h"
#include "Core/UCDev.h"
#include "EnhancedInputComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Core/UCDamageTypes.h"
#include "Core/UCLog.h"
#include "Core/UCTelemetry.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Inventory/UCInventoryComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Match/UCMarkers.h"
#include "Match/UCTestBot.h"
#include "Net/UnrealNetwork.h"
#include "TimerManager.h"
#include "UObject/ConstructorHelpers.h"
#include "Vehicles/UCVehicle.h"
using UCRules::EMatchState;

void AUCMatchGameState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME(AUCMatchGameState, State);
	DOREPLIFETIME(AUCMatchGameState, StateEndTime);
	DOREPLIFETIME(AUCMatchGameState, PlayersAlive);
	DOREPLIFETIME(AUCMatchGameState, WinnerTeam);
	DOREPLIFETIME(AUCMatchGameState, bHasTestBots);
	DOREPLIFETIME(AUCMatchGameState, Storm);
}

AUCAirship::AUCAirship()
{
	PrimaryActorTick.bCanEverTick = true;
	bReplicates = true;
	bAlwaysRelevant = true;
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	SetRootComponent(Mesh);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Shape(TEXT("/Engine/BasicShapes/Cube.Cube"));
	Mesh->SetStaticMesh(Shape.Object);
	Mesh->SetRelativeScale3D(FVector(30, 10, 6));
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Mesh->SetMobility(EComponentMobility::Movable);
}
void AUCAirship::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME(AUCAirship, Start); DOREPLIFETIME(AUCAirship, End); DOREPLIFETIME(AUCAirship, StartTime); DOREPLIFETIME(AUCAirship, Duration);
}
void AUCAirship::Tick(float Dt)
{
	Super::Tick(Dt);
	const AGameStateBase* G = GetWorld()->GetGameState();
	if (!G || Start.Equals(End)) return;
	const double T = FMath::Clamp((G->GetServerWorldTimeSeconds() - StartTime) / FMath::Max(1.f, Duration), 0.0, 1.0);
	SetActorLocationAndRotation(FMath::Lerp(Start, End, T), (End - Start).Rotation());
}

AUCMatchPlayerController::AUCMatchPlayerController() { PlayerCameraManagerClass = AUCCameraManager::StaticClass(); Markers = CreateDefaultSubobject<UUCMarkerComponent>(TEXT("Markers")); }
AUCCameraManager* AUCMatchPlayerController::GetCam() const { return Cast<AUCCameraManager>(PlayerCameraManager); }
void AUCMatchPlayerController::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME_CONDITION(AUCMatchPlayerController, bFreeCamAllowed, COND_OwnerOnly); }
void AUCMatchPlayerController::CycleView(int32 Way)
{
	AUCCameraManager* Cam = GetCam();
	if (!Cam) return;
	if (Cam->IsKillcam()) Cam->SkipKillcam(); else Cam->Mode = UCRules::NextSpectate(Cam->Mode, Way, bFreeCamAllowed);
}
void AUCMatchPlayerController::ClientKillcam_Implementation(const TArray<FUCViewFrame>& In)
{
	AUCCameraManager* Cam = GetCam();
	if (!Cam || In.Num() < 5 || In.Num() > 80) return;
	std::vector<UCRules::FViewFrame> F;
	for (const FUCViewFrame& S : In) F.push_back({S.Age / 100.f, {S.Eye.X, S.Eye.Y, S.Eye.Z}, FRotator::DecompressAxisFromShort(S.Yaw), static_cast<float>(FRotator::NormalizeAxis(FRotator::DecompressAxisFromShort(S.Pitch)))});
	Cam->PlayKillcam(MoveTemp(F));
}
void AUCMatchPlayerController::SetupInputComponent()
{
	Super::SetupInputComponent();
	UEnhancedInputComponent* E = Cast<UEnhancedInputComponent>(InputComponent);
	if (const UInputAction* Jump = E && GetInputConfig() ? GetInputConfig()->Find(TEXT("Jump")) : nullptr) E->BindAction(Jump, ETriggerEvent::Started, this, &AUCMatchPlayerController::LeavePressed);
	if (const UInputAction* Next = E && GetInputConfig() ? GetInputConfig()->Find(TEXT("SpectateNext")) : nullptr) E->BindActionValueLambda(Next, ETriggerEvent::Started, [this](const FInputActionValue&) { ServerSpectate(1); });
	if (const UInputAction* Prev = E && GetInputConfig() ? GetInputConfig()->Find(TEXT("SpectatePrev")) : nullptr) E->BindActionValueLambda(Prev, ETriggerEvent::Started, [this](const FInputActionValue&) { ServerSpectate(-1); });
	if (const UInputAction* View = E && GetInputConfig() ? GetInputConfig()->Find(TEXT("SpectateView")) : nullptr) E->BindActionValueLambda(View, ETriggerEvent::Started, [this](const FInputActionValue&) { CycleView(1); });
	for (const auto& [Name, Kind] : {TPair<const TCHAR*, uint8>(TEXT("Ping"), 0), TPair<const TCHAR*, uint8>(TEXT("PingDanger"), 1)}) if (const UInputAction* Ping = E && GetInputConfig() ? GetInputConfig()->Find(Name) : nullptr) E->BindActionValueLambda(Ping, ETriggerEvent::Started, [this, Kind](const FInputActionValue&) { if (GetPawn()) Markers->MarkAim(Kind); });
	for (const TCHAR* Name : {TEXT("LookMouse"), TEXT("LookStick")}) if (const UInputAction* Look = E && GetInputConfig() ? GetInputConfig()->Find(Name) : nullptr)
		E->BindActionValueLambda(Look, ETriggerEvent::Triggered, [this](const FInputActionValue& V) { if (!bSpectating) return; const FVector2D A = V.Get<FVector2D>(); AddYawInput(A.X); AddPitchInput(A.Y); });   // orbit
}
void AUCMatchPlayerController::PlayerTick(float Dt)
{
	Super::PlayerTick(Dt);
	const AUCMatchGameState* GS = GetWorld()->GetGameState<AUCMatchGameState>();
	const AUCPlayerState* P = GetPlayerState<AUCPlayerState>();
	const bool bNow = !GetPawn() && GS && P && P->TeamId != INDEX_NONE && GS->GetState() >= EMatchState::Playing;
	if (bNow == bSpectating) return;
	bSpectating = bNow;
	if (bNow) PushInputContext(EUCInputContext::Spectator); else PopInputContext(EUCInputContext::Spectator);
}
void AUCMatchPlayerController::ServerSpectate_Implementation(int8 Way)
{
	if (GetPawn() || !SpectateLimit.Take(GetWorld()->GetTimeSeconds())) return;
	RefreshSpectate(Way < 0 ? -1 : 1, LastKiller.Get());
}
void AUCMatchPlayerController::RefreshSpectate(int8 Way, APawn* Killer)
{
	const AUCPlayerState* Me = GetPlayerState<AUCPlayerState>();
	if (!Me || GetPawn()) return;
	if (Killer) LastKiller = Killer;
	std::vector<UCRules::FWatchable> All; int32 KillerId = 0, Now = 0;
	TMap<int32, APawn*> Pawns;
	for (const APlayerState* S : GetWorld()->GetGameState()->PlayerArray)
	{
		const AUCPlayerState* U = Cast<AUCPlayerState>(S); APawn* P = S ? S->GetPawn() : nullptr;
		const UUCHealthComponent* H = P ? P->FindComponentByClass<UUCHealthComponent>() : nullptr;
		if (!U) continue;
		All.push_back({U->GetPlayerId(), U->TeamId, H && H->IsAlive()}); Pawns.Add(U->GetPlayerId(), P);
		if (P && P == Killer) KillerId = U->GetPlayerId();
		if (P && P == GetViewTarget()) Now = U->GetPlayerId();
	}
	const int32 Next = UCRules::NextWatched(UCRules::WatchList(All, Me->GetPlayerId(), Me->TeamId), Now, Way, KillerId);
	if (APawn* const* P = Pawns.Find(Next); P && *P && *P != GetViewTarget()) SetViewTargetWithBlend(*P, 0.25f);
}
void AUCMatchPlayerController::LeavePressed() { if (!GetPawn()) ServerLeaveAirship(); }
void AUCMatchPlayerController::ServerLeaveAirship_Implementation() { if (GetPawn() || !AirshipLimit.Take(GetWorld()->GetTimeSeconds())) return; if (AUCMatchGameMode* M = GetWorld()->GetAuthGameMode<AUCMatchGameMode>()) M->LeaveAirship(this); }

AUCMatchGameMode::AUCMatchGameMode()
{
	GameStateClass = AUCMatchGameState::StaticClass();
	PlayerControllerClass = AUCMatchPlayerController::StaticClass();
}
double AUCMatchGameMode::Now() const { return GetWorld()->GetTimeSeconds(); }
void AUCMatchGameMode::InitGame(const FString& Map, const FString& Options, FString& Error)
{
	Super::InitGame(Map, Options, Error);
	TeamSize = FMath::Clamp(UGameplayStatics::GetIntOption(Options, TEXT("TeamSize"), 1), 1, 4);
	MatchId = UGameplayStatics::ParseOption(Options, TEXT("MatchId")).Left(64);
	bKillcam = UGameplayStatics::GetIntOption(Options, TEXT("KillCam"), 0) > 0;
	bFreeCam = UGameplayStatics::GetIntOption(Options, TEXT("FreeCam"), 0) > 0;
	MinPlayers = FMath::Clamp(UGameplayStatics::GetIntOption(Options, TEXT("MinPlayers"), 2), 1, 100);
#if !UE_BUILD_SHIPPING
	TestBots = FMath::Clamp(UGameplayStatics::GetIntOption(Options, TEXT("TestBots"), 0), 0, 99);
#endif
}
void AUCMatchGameMode::PreLogin(const FString& Options, const FString& Address, const FUniqueNetIdRepl& Id, FString& Error)
{
	Super::PreLogin(Options, Address, Id, Error);
	if (Error.IsEmpty() && GS() && GS()->GetState() > EMatchState::Warmup) Error = TEXT("MatchInProgress");
	if (Error.IsEmpty() && !CheckItemHash(Options)) Error = TEXT("UpdateRequired");   // the client's item data differs from this server's
}
bool AUCMatchGameMode::CheckItemHash(const FString& Options) const
{
	const UUCItemRegistrySubsystem* Reg = GetGameInstance() ? GetGameInstance()->GetSubsystem<UUCItemRegistrySubsystem>() : nullptr;
	if (!Reg || Reg->GetRules().Num() == 0) return true;
	const FString Sent = UGameplayStatics::ParseOption(Options, TEXT("ItemHash"));
#if !UE_BUILD_SHIPPING
	if (Sent.IsEmpty()) return true;   // editor and test clients may omit it; shipping builds may not
#endif
	return Reg->AcceptsClient(Sent);
}
void AUCMatchGameMode::BeginPlay()
{
	Super::BeginPlay();
	Enter(EMatchState::WaitingForPlayers, 0.f);
	GetWorldTimerManager().SetTimer(StepTimer, this, &AUCMatchGameMode::Step, 1.f, true);
	GetWorldTimerManager().SetTimer(ViewTimer, this, &AUCMatchGameMode::RecordViews, 0.1f, true);
}
void AUCMatchGameMode::Enter(EMatchState S, float Seconds)
{
	GS()->State = static_cast<uint8>(S);
	static const TCHAR* Names[] = {TEXT("WaitingForPlayers"), TEXT("Warmup"), TEXT("Airship"), TEXT("Playing"), TEXT("Ended")};
	UE_LOG(LogUCMatch, Display, TEXT("UC match state: %s"), Names[static_cast<int32>(S)]);   // Tools/run_server_local.sh looks for this line
	GS()->StateEndTime = Seconds > 0.f ? Now() + Seconds : 0.0;
}
void AUCMatchGameMode::HandleStartingNewPlayer_Implementation(APlayerController* PC) { if (GS()->GetState() <= EMatchState::Warmup) SpawnWarmupPawn(PC); }
void AUCMatchGameMode::SpawnWarmupPawn(AController* C)
{
	const FVector2D P = FMath::RandPointInCircle(1500.f);
	RestartPlayerAtTransform(C, FTransform(FVector(P.X, P.Y - 4000.0, 200.0)));
}
void AUCMatchGameMode::RespawnWarmup(TWeakObjectPtr<AController> C) { if (C.IsValid() && !C->GetPawn() && GS()->GetState() <= EMatchState::Warmup) SpawnWarmupPawn(C.Get()); }
void AUCMatchGameMode::FinishRestartPlayer(AController* C, const FRotator& R)
{
	Super::FinishRestartPlayer(C, R);
	if (UUCHealthComponent* H = C && C->GetPawn() ? C->GetPawn()->FindComponentByClass<UUCHealthComponent>() : nullptr)
		{ H->OnEliminated.AddUObject(this, &AUCMatchGameMode::HandleEliminated); H->bDownInsteadOfDie = TeamSize > 1; }
}
void AUCMatchGameMode::SpawnTestBots()
{
#if !UE_BUILD_SHIPPING
	for (int32 i = 0; i < TestBots; ++i)
		if (AUCTestBot* B = GetWorld()->SpawnActor<AUCTestBot>()) { B->PlayerState->SetPlayerName(FString::Printf(TEXT("TEST BOT %d"), i + 1)); SpawnWarmupPawn(B); }
	GS()->bHasTestBots = TestBots > 0;
	TestBots = 0;
#endif
}
void AUCMatchGameMode::Step()
{
	const double T = Now();
	const bool bDue = GS()->StateEndTime > 0.0 && T >= GS()->StateEndTime;
	switch (GS()->GetState())
	{
	case EMatchState::WaitingForPlayers:
		if (GetNumPlayers() > 0 && TestBots > 0) SpawnTestBots();
		GS()->PlayersAlive = GS()->PlayerArray.Num();
		if (GetNumPlayers() > 0 && GS()->PlayerArray.Num() >= MinPlayers) Enter(EMatchState::Warmup, 30.f);
		break;
	case EMatchState::Warmup:
		GS()->PlayersAlive = GS()->PlayerArray.Num();
		if (GS()->PlayerArray.Num() < MinPlayers) Enter(EMatchState::WaitingForPlayers, 0.f);
		else if (bDue) BeginAirship();
		break;
	case EMatchState::Airship:
		if (bDue)
		{
			for (const TObjectPtr<AController>& C : Aboard.Array()) LeaveAirship(C);   // last stop
			if (Airship) Airship->Destroy();
			Airship = nullptr;
			Enter(EMatchState::Playing, 0.f);
		}
		StormDamage(T);
		break;
	case EMatchState::Playing: StormDamage(T); break;
	case EMatchState::Ended: if (bDue) { GetWorldTimerManager().ClearTimer(StepTimer); GetWorld()->ServerTravel(TEXT("?Restart")); } break;
	}
}
void AUCMatchGameMode::BeginAirship()
{
	// Parties come from matchmaking tickets; players without one are placed alone.
	std::vector<std::vector<int32_t>> Parties;
	TMap<int32, int32> PartySlot;
	MatchStart = Now();
	TMap<int32, AUCPlayerState*> ById;
	for (APlayerState* P : GS()->PlayerArray) if (AUCPlayerState* U = Cast<AUCPlayerState>(P)) 
	{
		ById.Add(U->GetPlayerId(), U);
		const int32* Slot = U->Party != INDEX_NONE ? PartySlot.Find(U->Party) : nullptr;
		if (Slot && static_cast<int32>(Parties[*Slot].size()) < TeamSize) { Parties[*Slot].push_back(U->GetPlayerId()); continue; }
		if (U->Party != INDEX_NONE) PartySlot.Add(U->Party, static_cast<int32>(Parties.size()));
		Parties.push_back({U->GetPlayerId()});
	}
	const auto Teams = UCRules::AssignTeams(Parties, TeamSize);
	TeamsAtStart = static_cast<int32>(Teams.size());
	for (int32 t = 0; t < TeamsAtStart; ++t) for (const int32_t Id : Teams[t]) { ById[Id]->TeamId = t; ById[Id]->Eliminations = 0; ById[Id]->Placement = 0; Tracker.AddPlayer(Id, t); }
	GS()->PlayersAlive = Tracker.PlayersAlive();

	const FVector Dir = FRotator(0, FMath::FRandRange(0.f, 360.f), 0).Vector();
	Airship = GetWorld()->SpawnActor<AUCAirship>();
	Airship->Start = Dir * -170000.0 + FVector(0, 0, 45000); Airship->End = Dir * 170000.0 + FVector(0, 0, 45000);
	Airship->StartTime = Now();
	Airship->SetActorLocation(Airship->Start);
	for (FConstControllerIterator It = GetWorld()->GetControllerIterator(); It; ++It)
	{
		AController* C = It->Get();
		if (!C || !C->GetPlayerState<AUCPlayerState>()) continue;
		if (APawn* P = C->GetPawn()) { C->UnPossess(); P->Destroy(); }
		Aboard.Add(C);
		if (APlayerController* PC = Cast<APlayerController>(C)) PC->SetViewTarget(Airship);
	}
	Enter(EMatchState::Airship, Airship->Duration);
	GS()->Storm = FUCStorm();
	NextStormPhase(Now());
	const int32 People = GetNumPlayers();
	UUCTelemetrySubsystem::Record(this, TEXT("match_start"), {{TEXT("match_id"), MatchId}, {TEXT("mode"), TeamSize == 1 ? TEXT("solo") : TeamSize == 2 ? TEXT("duo") : TEXT("squad")},
		{TEXT("players"), FString::FromInt(People)}, {TEXT("bots"), FString::FromInt(GS()->PlayerArray.Num() - People)}, {TEXT("teams"), FString::FromInt(TeamsAtStart)}});
}
void AUCMatchGameMode::LeaveAirship(AController* C)
{
	if (!C || !Airship || !Aboard.Remove(C)) return;
	RestartPlayerAtTransform(C, FTransform(FRotator(0, Airship->GetActorRotation().Yaw, 0), Airship->GetActorLocation() - FVector(0, 0, 700)));
	if (const AUCCharacter* P = Cast<AUCCharacter>(C->GetPawn())) P->GetUCMovement()->StartFreefall();
	else MarkOut(C);   // a failed spawn must never leave a ghost that blocks the match from ending
}
void AUCMatchGameMode::NextStormPhase(double T)
{
	FUCStorm& S = GS()->Storm;
	const std::vector<UCRules::FStormPhase>& Phases = UCRules::DefaultStorm();
	if (S.Phase + 1 >= static_cast<int32>(Phases.size())) return;
	const UCRules::FStormPhase& P = Phases[++S.Phase];
	S.From = S.To; S.FromR = S.ToR;
	const UCRules::FCircle N = UCRules::NextCircle({S.From.X, S.From.Y, S.FromR}, P.EndRadius * 100.0, FMath::FRand(), FMath::FRand());
	S.To = FVector2D(N.X, N.Y); S.ToR = N.R;
	S.ShrinkStart = T + P.WaitSec; S.ShrinkEnd = S.ShrinkStart + P.ShrinkSec; S.Dps = P.DamagePerSec;
}
void AUCMatchGameMode::StormDamage(double T)
{
	if (T >= GS()->Storm.ShrinkEnd) NextStormPhase(T);
	const UCRules::FCircle Safe = GS()->Storm.At(T);
	const float Dps = GS()->Storm.Dps;
	TArray<APawn*> Outside;
	for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It)
		if (UCRules::InStorm(Safe, It->GetActorLocation().X, It->GetActorLocation().Y) || It->GetActorLocation().Z < -5000.0) Outside.Add(*It);
	for (APawn* P : Outside) if (IsValid(P)) UGameplayStatics::ApplyDamage(P, Dps, nullptr, nullptr, UUCDamageType_BypassShield::StaticClass());
}
void AUCMatchGameMode::HandleEliminated(APawn* Victim, AController* Killer)
{
	AController* C = Victim ? Victim->GetController() : nullptr;
	if (GS()->GetState() <= EMatchState::Warmup)
	{
		RetireBody(Victim);
		FTimerHandle H;
		GetWorldTimerManager().SetTimer(H, FTimerDelegate::CreateUObject(this, &AUCMatchGameMode::RespawnWarmup, TWeakObjectPtr<AController>(C)), 2.f, false);
		return;
	}
	if (Killer && Killer != C) if (AUCPlayerState* K = Killer->GetPlayerState<AUCPlayerState>()) ++K->Eliminations;
	if (UUCInventoryComponent* Inv = Victim->FindComponentByClass<UUCInventoryComponent>()) Inv->DropAll();
	RecordElimination(Victim);
	if (AUCCharacter* Body = Cast<AUCCharacter>(Victim); Body && Body->GetRide()) Body->GetRide()->Leave(*Body, true);
	RetireBody(Victim);
	APlayerController* PC = Cast<APlayerController>(C);
	MarkOut(C);
	if (AUCMatchPlayerController* MPC = Cast<AUCMatchPlayerController>(PC)) { MPC->RefreshSpectate(0, Killer ? Killer->GetPawn() : nullptr); if (bKillcam && Killer && Killer->GetPawn()) SendKillcam(MPC, Killer->GetPawn()); }
}
void AUCMatchGameMode::RecordViews()
{
	// Ten times a second. With the killcam off this only hands spectators over when the player they watch is gone.
	const double T = Now();
	for (auto It = Views.CreateIterator(); It; ++It) if (!It.Key().IsValid()) It.RemoveCurrent();
	for (FConstControllerIterator It = GetWorld()->GetControllerIterator(); It; ++It)
	{
		APawn* P = It->IsValid() ? (*It)->GetPawn() : nullptr;
		if (P && bKillcam) { const FRotator R = P->GetViewRotation(); const FVector E = P->GetPawnViewLocation(); Views.FindOrAdd(P).Add(T, {E.X, E.Y, E.Z}, R.Yaw, FRotator::NormalizeAxis(R.Pitch)); }
		AUCMatchPlayerController* PC = It->IsValid() ? Cast<AUCMatchPlayerController>(It->Get()) : nullptr;
		if (!PC || PC->GetPawn() || GS()->GetState() != EMatchState::Playing) continue;
		PC->bFreeCamAllowed = bFreeCam || UCDev::IsAllowed(GetWorld());
		const APawn* Seen = Cast<APawn>(PC->GetViewTarget());
		const UUCHealthComponent* H = Seen ? Seen->FindComponentByClass<UUCHealthComponent>() : nullptr;
		if (!H || !H->IsAlive() || !Seen->GetController()) PC->RefreshSpectate(0, nullptr);   // late joiners and handovers
	}
}
void AUCMatchGameMode::SendKillcam(APlayerController* Victim, const APawn* Killer)
{
	const UCRules::FViewRecorder* R = Views.Find(Killer);
	AUCMatchPlayerController* PC = Cast<AUCMatchPlayerController>(Victim);
	if (!R || !PC) return;
	TArray<FUCViewFrame> Out;
	for (const UCRules::FViewFrame& F : R->Take(Now())) { FUCViewFrame S; S.Eye = FVector(F.Eye.X, F.Eye.Y, F.Eye.Z); S.Age = static_cast<uint16>(F.Age * 100.f); S.Yaw = FRotator::CompressAxisToShort(F.Yaw); S.Pitch = FRotator::CompressAxisToShort(F.Pitch); Out.Add(S); }
	PC->ClientKillcam(Out);
}
void AUCMatchGameMode::RetireBody(APawn* Victim)
{
	// The player lets go of the body; the body stays on every client, where UUCBodySubsystem removes it. Nothing about it costs bandwidth any more.
	Victim->DetachFromControllerPendingDestroy();
	Victim->TearOff();
	Victim->SetLifeSpan(GetNetMode() == NM_DedicatedServer ? 3.f : 12.f);
}
void AUCMatchGameMode::RecordElimination(APawn* Victim)
{
	const UUCHealthComponent* H = Victim->FindComponentByClass<UUCHealthComponent>();
	if (!H) return;
	UUCTelemetrySubsystem::Record(this, TEXT("elimination"), {{TEXT("match_id"), MatchId}, {TEXT("cause"), H->LastCause.ToString()}, {TEXT("item_id"), FString::FromInt(H->LastHit.ItemId)},
		{TEXT("distance_m"), FString::SanitizeFloat(H->LastHit.Distance / 100.f)}, {TEXT("headshot"), H->LastHit.bHead ? TEXT("true") : TEXT("false")},
		{TEXT("storm_phase"), FString::FromInt(GS()->Storm.Phase)}, {TEXT("match_time_s"), FString::FromInt(Now() - MatchStart)}});
}
void AUCMatchGameMode::RecordEnd(bool bCompleted)
{
	if (bEndRecorded || GS()->GetState() < EMatchState::Airship) return;
	bEndRecorded = true;
	UUCTelemetrySubsystem::Record(this, TEXT("match_end"), {{TEXT("match_id"), MatchId}, {TEXT("duration_s"), FString::FromInt(Now() - MatchStart)}, {TEXT("players"), FString::FromInt(GS()->PlayerArray.Num())}, {TEXT("completed"), bCompleted ? TEXT("true") : TEXT("false")}});
}
bool AUCMatchGameMode::DevSetStormPhase(int32 Phase)
{
#if !UE_BUILD_SHIPPING
	FUCStorm& S = GS()->Storm;
	if (GS()->GetState() != EMatchState::Playing && GS()->GetState() != EMatchState::Airship) return false;
	if (Phase < 0 || Phase >= static_cast<int32>(UCRules::DefaultStorm().size())) return false;
	S = FUCStorm();   // start wide again
	for (int32 i = 0; i <= Phase; ++i) NextStormPhase(Now());   // every circle still nests in the one before
	return true;
#else
	return false;
#endif
}
bool AUCMatchGameMode::DevSkipPhase()
{
#if !UE_BUILD_SHIPPING
	if (GS()->StateEndTime > 0.0) { GS()->StateEndTime = Now(); return true; }   // warmup, flight, end screen: Step moves on
	if (GS()->GetState() != EMatchState::Playing) return false;
	FUCStorm& S = GS()->Storm;
	if (Now() < S.ShrinkStart) { const double D = S.ShrinkStart - Now(); S.ShrinkStart -= D; S.ShrinkEnd -= D; } else S.ShrinkEnd = Now();
	return true;
#else
	return false;
#endif
}
void AUCMatchGameMode::DevSpawnCrowd(int32 Count, const FVector& Near)
{
#if !UE_BUILD_SHIPPING
	for (int32 i = 0; i < Count; ++i)
	{
		AUCTestBot* B = GetWorld()->SpawnActor<AUCTestBot>();
		if (!B) continue;
		B->PlayerState->SetPlayerName(FString::Printf(TEXT("TEST BOT C%d"), i + 1));
		RestartPlayerAtTransform(B, FTransform(Near + FVector((i % 10 - 4.5) * 180.0, (i / 10 + 2) * 180.0, 60.0)));
	}
	GS()->bHasTestBots = true;
#endif
}
void AUCMatchGameMode::MarkOut(AController* C)
{
	AUCPlayerState* Me = C ? C->GetPlayerState<AUCPlayerState>() : nullptr;
	if (!Me || GS()->GetState() < EMatchState::Airship || GS()->GetState() == EMatchState::Ended) return;
	const int32 Place = Tracker.Eliminate(Me->GetPlayerId());
	if (Me->SecondsAlive <= 0.0) Me->SecondsAlive = Now() - MatchStart;
	if (Place > 0) for (APlayerState* P : GS()->PlayerArray) if (AUCPlayerState* U = Cast<AUCPlayerState>(P)) if (U->TeamId == Me->TeamId) U->Placement = Place;
	GS()->PlayersAlive = Tracker.PlayersAlive();
	const bool bOver = TeamsAtStart > 1 ? Tracker.IsOver() : Tracker.TeamsAlive() == 0;   // one-team test sessions run until that team is out
	if (!bOver) return;
	GS()->WinnerTeam = Tracker.Winner();
	for (APlayerState* P : GS()->PlayerArray) if (AUCPlayerState* U = Cast<AUCPlayerState>(P)) if (U->TeamId == GS()->WinnerTeam && U->TeamId != INDEX_NONE) { U->Placement = 1; if (U->SecondsAlive <= 0.0) U->SecondsAlive = Now() - MatchStart; }
	RecordEnd(true);
	Enter(EMatchState::Ended, 15.f);
	OnMatchEnded.Broadcast();
}
void AUCMatchGameMode::Logout(AController* C)
{
	Aboard.Remove(C);
	MarkOut(C);
	if (APawn* P = C ? C->GetPawn() : nullptr)
	{
		if (UUCInventoryComponent* Inv = P->FindComponentByClass<UUCInventoryComponent>()) Inv->DropAll();
		P->Destroy();
	}
	Super::Logout(C);
}
