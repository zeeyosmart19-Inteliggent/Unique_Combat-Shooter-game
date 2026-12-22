#include "Game/UCPlayerCharacter.h"
#include "Building/UCBuilding.h"
#include "Character/UCActionComponent.h"
#include "Character/UCInputConfig.h"
#include "Combat/UCHealthComponent.h"
#include "Combat/UCDownedComponent.h"
#include "Combat/UCWeaponComponent.h"
#include "Combat/UCWeaponPresentation.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Core/UCServerLifecycle.h"
#include "Cosmetics/UCCosmeticComponent.h"
#include "Engine/StaticMesh.h"
#include "EngineUtils.h"
#include "Engine/GameInstance.h"
#include "EnhancedInputComponent.h"
#include "Inventory/UCInventoryComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Match/UCMatchServices.h"
#include "Online/UCBackend.h"
#include "Online/UCAgones.h"
#include "Rules/JoinTicket.h"
#include "TimerManager.h"
#include "UI/UCMatchHUD.h"
#include "UObject/ConstructorHelpers.h"
#include "World/UCGreyboxIsland.h"
#include "World/UCInteraction.h"

AUCPlayerCharacter::AUCPlayerCharacter(const FObjectInitializer& OI) : Super(OI)
{
	Inventory = CreateDefaultSubobject<UUCInventoryComponent>(TEXT("Inventory"));
	Health = CreateDefaultSubobject<UUCHealthComponent>(TEXT("Health"));
	Downed = CreateDefaultSubobject<UUCDownedComponent>(TEXT("Downed"));
	Weapon = CreateDefaultSubobject<UUCWeaponComponent>(TEXT("Weapon"));
	WeaponShow = CreateDefaultSubobject<UUCWeaponPresentation>(TEXT("WeaponShow"));
	Build = CreateDefaultSubobject<UUCBuildComponent>(TEXT("Build"));
	Interaction = CreateDefaultSubobject<UUCInteractionComponent>(TEXT("Interaction"));
	Cosmetics = CreateDefaultSubobject<UUCCosmeticComponent>(TEXT("Cosmetics"));
	GreyboxBody = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("GreyboxBody"));
	GreyboxBody->SetupAttachment(RootComponent);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Shape(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	GreyboxBody->SetStaticMesh(Shape.Object);
	GreyboxBody->SetRelativeScale3D(FVector(0.6f, 0.6f, 1.7f));
	GreyboxBody->SetCollisionEnabled(ECollisionEnabled::NoCollision);
}
void AUCPlayerCharacter::PostInitializeComponents()
{
	Super::PostInitializeComponents();
	if (GetMesh() && GetMesh()->GetSkeletalMeshAsset()) GreyboxBody->SetVisibility(false);
	Inventory->OnHeldChanged.AddUObject(this, &AUCPlayerCharacter::RefreshHeld);
	Actions->OnDied.AddUObject(this, &AUCPlayerCharacter::ShowDeath);
}
bool AUCPlayerCharacter::HasGliderMesh() const { return Cosmetics->HasGlider(); }
void AUCPlayerCharacter::BeginPlay() { Super::BeginPlay(); RefreshHeld(); }
void AUCPlayerCharacter::EndPlay(const EEndPlayReason::Type Reason) { SetBuildContext(false); Super::EndPlay(Reason); }
void AUCPlayerCharacter::RefreshHeld()
{
	const FUCItemDef* D = UCItems::Find(Inventory->HeldItem);
	if (bPose) Actions->SetHeld(-2, EUCWeaponClass::BuildTool); else Actions->SetHeld(Inventory->HeldItem, D ? D->Class : EUCWeaponClass::Unarmed);
	Cosmetics->SetHeldRarity(Inventory->HeldRarity);
}
void AUCPlayerCharacter::SetBuildContext(bool bOn)
{
	if (bOn == bBuildContext) return;
	AUCPlayerController* PC = bOn ? Cast<AUCPlayerController>(GetController()) : ContextOwner.Get();
	if (bOn && (!PC || !PC->IsLocalController())) return;
	bBuildContext = bOn; ContextOwner = PC;
	if (!PC) return;
	if (bOn) PC->PushInputContext(EUCInputContext::Build); else PC->PopInputContext(EUCInputContext::Build);
}
void AUCPlayerCharacter::Tick(float Dt)
{
	Super::Tick(Dt);
	if (Actions->IsDead()) return;
	if (IsLocallyControlled() && IsPlayerControlled())
	{
		SetBuildContext(Build->bBuildMode);
		if (Build->bBuildMode != bSentPose) { bSentPose = Build->bBuildMode; Build->ServerSetBuildPose(bSentPose); }
	}
	const bool bNow = IsLocallyControlled() ? Build->bBuildMode : Build->bBuildPose;
	if (bNow != bPose) { bPose = bNow; RefreshHeld(); }
	// The greybox body follows the capsule, so crouching and sliding are visible before art exists.
	if (GreyboxBody->IsVisible())
	{
		const float Half = GetCapsuleComponent()->GetScaledCapsuleHalfHeight();
		GreyboxBody->SetRelativeScale3D(FVector(0.6f, 0.6f, FMath::FInterpTo(GreyboxBody->GetRelativeScale3D().Z, Half / 50.f * 0.97f, Dt, 18.f)));
	}
}
void AUCPlayerCharacter::ShowDeath()
{
	Build->bBuildMode = false; SetBuildContext(false);
	Weapon->SetTrigger(false);
	Weapon->SetComponentTickEnabled(false); Build->SetComponentTickEnabled(false);
	GreyboxBody->SetRelativeLocationAndRotation(FVector(0, 0, 30.f - GetCapsuleComponent()->GetScaledCapsuleHalfHeight()), FRotator(90.f, 0.f, 0.f));   // lies down; a skeletal body uses its clip and ragdoll
}
void AUCPlayerCharacter::SetupPlayerInputComponent(UInputComponent* PIC)
{
	Super::SetupPlayerInputComponent(PIC);
	UEnhancedInputComponent* E = Cast<UEnhancedInputComponent>(PIC);
	if (!E || !InputConfig) return;
	// Named actions only. A raw key here would ignore the player's own bindings.
	const auto On = [&](const TCHAR* Name, TFunction<void()> Fn, ETriggerEvent When = ETriggerEvent::Started)
	{
		if (const UInputAction* A = InputConfig->Find(Name)) E->BindActionValueLambda(A, When, [Fn](const FInputActionValue&) { Fn(); });
	};
	On(TEXT("Fire"), [this]() { FirePressed(); });
	On(TEXT("Fire"), [this]() { FireReleased(); }, ETriggerEvent::Completed);
	On(TEXT("Fire"), [this]() { FireReleased(); }, ETriggerEvent::Canceled);
	On(TEXT("BuildPlace"), [this]() { Build->Place(); });
	On(TEXT("Reload"), [this]() { Reload(); });
	On(TEXT("Interact"), [this]() { Interact(); });
	On(TEXT("Interact"), [this]() { Interaction->StopInteract(); }, ETriggerEvent::Completed);
	const TCHAR* Slots[] = {TEXT("Slot1"), TEXT("Slot2"), TEXT("Slot3"), TEXT("Slot4"), TEXT("Slot5")};
	for (int32 i = 0; i < 5; ++i) On(Slots[i], [this, i]() { Build->bBuildMode = false; Inventory->ServerSelect(i); });
	On(TEXT("Tool"), [this]() { Build->bBuildMode = false; Inventory->ServerSelect(-1); });
	On(TEXT("NextSlot"), [this]() { StepSlot(1); });
	On(TEXT("PrevSlot"), [this]() { StepSlot(-1); });
	On(TEXT("Drop"), [this]() { Inventory->ServerDrop(Inventory->ActiveSlot, 999); });
	On(TEXT("BuildMode"), [this]() { Build->Toggle(); });
	On(TEXT("CycleMaterial"), [this]() { Build->CycleMaterial(); });
	const TCHAR* Pieces[] = {TEXT("PieceWall"), TEXT("PieceFloor"), TEXT("PieceRamp"), TEXT("PieceRoof")};
	for (uint8 i = 0; i < 4; ++i) On(Pieces[i], [this, i]() { Build->SelectPiece(i); });
	On(TEXT("NextPiece"), [this]() { StepPiece(1); });
	On(TEXT("PrevPiece"), [this]() { StepPiece(-1); });
}
void AUCPlayerCharacter::StepSlot(int32 Way)
{
	// Tool, then the filled slots, wrapping round.
	const int32 N = Inventory->Slots.Num() + 1;
	for (int32 i = 1, At = Inventory->ActiveSlot + 1; i < N; ++i)
	{
		At = (At + Way + N) % N;
		if (At == 0 || Inventory->Slots[At - 1].ItemId != 0) { Inventory->ServerSelect(At - 1); return; }
	}
}
void AUCPlayerCharacter::StepPiece(int32 Way) { Build->SelectPiece(static_cast<uint8>((Build->PieceKind + Way + 4) % 4)); }
void AUCPlayerCharacter::FirePressed() { if (Build->bBuildMode) Build->Place(); else Weapon->SetTrigger(true); }
void AUCPlayerCharacter::FireReleased() { Weapon->SetTrigger(false); }
void AUCPlayerCharacter::TouchAction(uint32 P, uint32 R)
{
	if (P & 1) { InputJumpStarted(); InputDeployStarted(); }
	if (R & 1) { InputJumpCompleted(); InputDeployCompleted(); }
	if (P & 2) InputCrouchStarted();
	if (R & 2) InputCrouchCompleted();
	if (P & 4) { if (bIsAiming) InputAimCompleted(); else InputAimStarted(); }   // toggle on touch
	if (P & 8) Reload();
	if (P & 16) { if (GetRide()) ServerLeaveVehicle(); else Interact(); }
	if (R & 16) Interaction->StopInteract();
	if (P & 32) Build->Toggle();
	if (P & 64) InputSprintStarted();
	if (R & 64) InputSprintCompleted();
}
void AUCPlayerCharacter::Reload() { Weapon->Reload(); }
void AUCPlayerCharacter::Interact() { Interaction->TryInteract(); }

AUCGreyboxGameMode::AUCGreyboxGameMode() { DefaultPawnClass = AUCPlayerCharacter::StaticClass(); HUDClass = AUCMatchHUD::StaticClass(); }
void AUCGreyboxGameMode::BeginPlay()
{
	if (!TActorIterator<AUCGreyboxIsland>(GetWorld())) GetWorld()->SpawnActor<AUCGreyboxIsland>();
	Super::BeginPlay();
	if (UUCServerLifecycle* L = GetGameInstance()->GetSubsystem<UUCServerLifecycle>()) L->OnStopping.AddUObject(this, &AUCGreyboxGameMode::HandleStopping);
	if (!UCBackend::IsConfigured()) return;
	OnMatchEnded.AddUObject(this, &AUCGreyboxGameMode::ReportResults);
	GetWorldTimerManager().SetTimer(BeatTimer, this, &AUCGreyboxGameMode::Heartbeat, 10.f, true, 0.1f);
}
void AUCGreyboxGameMode::Heartbeat()
{
	PostState(GetGameState<AUCMatchGameState>()->GetState() == UCRules::EMatchState::WaitingForPlayers && GetNumPlayers() == 0 ? TEXT("ready") : TEXT("busy"));
}
void AUCGreyboxGameMode::HandleStopping()
{
	RecordEnd(false);
	if (!UCBackend::IsConfigured()) return;
	ReportResults();
	PostState(TEXT("gone"));
}
void AUCGreyboxGameMode::PostState(const TCHAR* State)
{
	TSharedRef<FJsonObject> J = MakeShared<FJsonObject>();
	J->SetStringField(TEXT("serverId"), UCBackend::Env(TEXT("UC_SERVER_ID"))); J->SetStringField(TEXT("address"), UCBackend::Env(TEXT("UC_PUBLIC_ADDRESS")));
	J->SetStringField(TEXT("region"), UCBackend::Env(TEXT("UC_REGION"))); J->SetStringField(TEXT("state"), State);
	UCBackend::ServerPost(TEXT("/v1/server/register"), J, nullptr);
}
void AUCGreyboxGameMode::PreLoginAsync(const FString& Options, const FString& Address, const FUniqueNetIdRepl& Id, const FOnPreLoginCompleteDelegate& Done)
{
	FString Error;
	PreLogin(Options, Address, Id, Error);
	if (!Error.IsEmpty()) { Done.ExecuteIfBound(Error); return; }
	if (!UCBackend::IsConfigured())
	{
#if UE_BUILD_SHIPPING
		Done.ExecuteIfBound(TEXT("ServerNotConfigured"));   // never run an open public server by accident
#else
		Done.ExecuteIfBound(FString());
#endif
		return;
	}
	const FString Ticket = UGameplayStatics::ParseOption(Options, TEXT("Ticket"));
	// Fleet servers know their match key from the allocation (annotations through the Agones sidecar): the ticket is checked here, offline, with the same bytes the matchmaker signed.
	if (const UUCAgonesClient* Ag = GetGameInstance()->GetSubsystem<UUCAgonesClient>(); Ag && Ag->IsActive())
	{
		UCRules::FTicketClaims C;
		const UCRules::ETicket R = Ag->GetMatchKey().IsEmpty() ? UCRules::ETicket::Malformed : UCRules::VerifyJoinTicket(TCHAR_TO_UTF8(*Ticket), TCHAR_TO_UTF8(*Ag->GetMatchKey()), TCHAR_TO_UTF8(*Ag->GetMatchId()), FDateTime::UtcNow().ToUnixTimestamp(), SeenTickets, C);
		if (R != UCRules::ETicket::Ok) { Done.ExecuteIfBound(R == UCRules::ETicket::Expired ? TEXT("TicketExpired") : R == UCRules::ETicket::Duplicate ? TEXT("TicketUsed") : R == UCRules::ETicket::WrongMatch ? TEXT("WrongMatch") : TEXT("TicketRejected")); return; }
		FTicket T; T.PlayerId = UTF8_TO_TCHAR(C.Player.c_str()); T.Party = C.Team; T.Name = T.PlayerId.Left(16); MatchId = Ag->GetMatchId(); Accepted.Add(Ticket, T); Done.ExecuteIfBound(FString()); return;
	}
	TSharedRef<FJsonObject> J = MakeShared<FJsonObject>();
	J->SetStringField(TEXT("ticket"), Ticket); J->SetStringField(TEXT("serverId"), UCBackend::Env(TEXT("UC_SERVER_ID")));
	TWeakObjectPtr<AUCGreyboxGameMode> Weak(this);
	UCBackend::ServerPost(TEXT("/v1/server/ticket"), J, [Weak, Ticket, Done](TSharedPtr<FJsonObject> R)
	{
		if (!Weak.IsValid() || !R) { Done.ExecuteIfBound(TEXT("TicketRejected")); return; }
		FTicket T; T.PlayerId = R->GetStringField(TEXT("playerId")); T.Name = R->GetStringField(TEXT("name")); T.Party = static_cast<int32>(R->GetNumberField(TEXT("party")));
		R->TryGetStringField(TEXT("appearance"), T.Appearance);
		Weak->MatchId = R->GetStringField(TEXT("match"));
		Weak->TeamSize = FMath::Clamp(static_cast<int32>(R->GetNumberField(TEXT("teamSize"))), 1, 4);
		Weak->Accepted.Add(Ticket, T);
		Done.ExecuteIfBound(FString());
	});
}
FString AUCGreyboxGameMode::InitNewPlayer(APlayerController* PC, const FUniqueNetIdRepl& Id, const FString& Options, const FString& Portal)
{
	const FString Error = Super::InitNewPlayer(PC, Id, Options, Portal);
	FTicket T;
	AUCPlayerState* P = PC ? PC->GetPlayerState<AUCPlayerState>() : nullptr;
	if (P && Accepted.RemoveAndCopyValue(UGameplayStatics::ParseOption(Options, TEXT("Ticket")), T)) { P->BackendId = T.PlayerId; P->Party = T.Party; P->Appearance = T.Appearance; P->SetPlayerName(T.Name); }
	return Error;
}
void AUCGreyboxGameMode::FinishRestartPlayer(AController* C, const FRotator& R)
{
	Super::FinishRestartPlayer(C, R);
	ApplyFace(C);
	if (AUCPlayerController* PC = Cast<AUCPlayerController>(C); PC && !PC->OnAppearance.IsBoundToObject(this)) PC->OnAppearance.AddWeakLambda(this, [PC]() { ApplyFace(PC); });
}
void AUCGreyboxGameMode::ApplyFace(AController* C)
{
	const AUCPlayerState* P = C ? C->GetPlayerState<AUCPlayerState>() : nullptr;
	const AUCPlayerCharacter* Me = C ? Cast<AUCPlayerCharacter>(C->GetPawn()) : nullptr;
	UCRules::FAppearance A;
	if (P && Me && UCRules::FromHex(TCHAR_TO_UTF8(*P->Appearance), A)) Me->Cosmetics->ServerSetAppearance(FUCCharacterAppearance::From(A));
}
void AUCGreyboxGameMode::ReportResults()
{
	if (bReported || GetGameState<AUCMatchGameState>()->GetState() < UCRules::EMatchState::Airship) return;   // nothing to report before the match
	bReported = true;
	// Known gap: players who disconnect before the end are missing here (Docs/STATUS.md).
	TArray<UCRules::FResultRow> Rows;
	for (const APlayerState* S : GameState->PlayerArray)
	{
		const AUCPlayerState* P = Cast<AUCPlayerState>(S);
		if (!P || P->BackendId.IsEmpty()) continue;
		UCRules::FResultRow R; R.Player = TCHAR_TO_UTF8(*P->BackendId); R.Placement = P->Placement; R.Eliminations = FMath::Min(99, P->Eliminations); R.SecondsAlive = FMath::FloorToInt(P->SecondsAlive); Rows.Add(R);
	}
	if (UUCResultUploader* U = GetGameInstance()->GetSubsystem<UUCResultUploader>()) U->Submit(MatchId, Rows);   // signed, retried, kept on disk if the backend is away
}
