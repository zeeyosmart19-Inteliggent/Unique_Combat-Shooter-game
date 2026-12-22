#include "Core/UCClasses.h"
#include "Character/UCCharacter.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Character/UCInputConfig.h"
#include "Core/UCDev.h"
#include "Core/UCLog.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"
#include "InputMappingContext.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/Parse.h"
#include "Net/UnrealNetwork.h"
#include "Core/UCSettings.h"
#include "Rules/Appearance.h"
#include "Rules/Input.h"

void AUCPlayerState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME(AUCPlayerState, TeamId);
	DOREPLIFETIME(AUCPlayerState, Eliminations);
	DOREPLIFETIME(AUCPlayerState, Placement);
}

bool AUCPlayerState::AreTeammates(const APawn* A, const APawn* B)
{
	const AUCPlayerState* PA = A ? A->GetPlayerState<AUCPlayerState>() : nullptr;
	const AUCPlayerState* PB = B ? B->GetPlayerState<AUCPlayerState>() : nullptr;
	return PA && PB && PA->TeamId != INDEX_NONE && PA->TeamId == PB->TeamId;
}

AUCGameModeBase::AUCGameModeBase()
{
	GameStateClass = AUCGameState::StaticClass();
	PlayerStateClass = AUCPlayerState::StaticClass();
	PlayerControllerClass = AUCPlayerController::StaticClass();
	DefaultPawnClass = AUCCharacter::StaticClass();
	HUDClass = AUCHUD::StaticClass();
}

AUCGameState::AUCGameState() { PrimaryActorTick.bCanEverTick = true; }
void AUCGameState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME(AUCGameState, ServerTickMs);
	DOREPLIFETIME(AUCGameState, ServerFps);
}
void AUCGameState::Tick(float Dt)
{
	Super::Tick(Dt);
	if (!HasAuthority()) return;
	const double Real = FApp::GetDeltaTime();
	WorkSum += FMath::Max(0.0, Real - FApp::GetIdleTime()); TimeSum += Real; ++Frames;
	if (TimeSum < 1.0) return;
	ServerTickMs = WorkSum / Frames * 1000.0; ServerFps = Frames / TimeSum;
	WorkSum = TimeSum = 0.0; Frames = 0;
}

const UUCInputConfig* AUCPlayerController::GetInputConfig() const
{
	const AUCCharacter* C = Cast<AUCCharacter>(GetPawn());
	return C && C->InputConfig ? C->InputConfig.Get() : UUCInputConfig::GetDefaultConfig();
}
void AUCPlayerController::AcknowledgePossession(APawn* P)
{
	Super::AcknowledgePossession(P);
	if (IsLocalController()) RefreshInputContexts();
}
void AUCPlayerController::PushInputContext(EUCInputContext Context) { PushedContexts.Add(Context); RefreshInputContexts(); }
void AUCPlayerController::PopInputContext(EUCInputContext Context)
{
	const int32 i = PushedContexts.FindLast(Context);
	if (i != INDEX_NONE) PushedContexts.RemoveAt(i);
	RefreshInputContexts();
}
void AUCPlayerController::RefreshInputContexts()
{
	const ULocalPlayer* LP = GetLocalPlayer();
	UEnhancedInputLocalPlayerSubsystem* Sub = LP ? LP->GetSubsystem<UEnhancedInputLocalPlayerSubsystem>() : nullptr;
	const UUCInputConfig* Config = GetInputConfig();
	if (!Sub || !Config) return;
	if (AppliedConfig && AppliedConfig != Config)
	{
		for (const EUCInputContext C : AppliedContexts) if (const UInputMappingContext* M = AppliedConfig->FindContext(C)) Sub->RemoveMappingContext(M);
		AppliedContexts.Reset();
	}
	AppliedConfig = Config;
	std::vector<UCRules::EInputContext> Stack = {UCRules::EInputContext::Ground};
	for (const EUCInputContext C : MovementContexts) Stack.push_back(static_cast<UCRules::EInputContext>(C));
	for (const EUCInputContext C : PushedContexts) Stack.push_back(static_cast<UCRules::EInputContext>(C));
	TArray<EUCInputContext> Want;
	for (const UCRules::EInputContext C : UCRules::ActiveContexts(Stack)) {
		const UInputMappingContext* M = Config->FindContext(static_cast<EUCInputContext>(C));
		if (M && !M->GetMappings().IsEmpty()) Want.Add(static_cast<EUCInputContext>(C));   // an empty context must not cause a rebuild on every jump
	}
	// Walking into water must not drop a held movement key. Every other change ignores keys already down.
	const auto OptionsFor = [](EUCInputContext C) { FModifyContextOptions O; O.bIgnoreAllPressedKeysUntilRelease = C != EUCInputContext::Swim; return O; };
	for (const EUCInputContext C : AppliedContexts) if (!Want.Contains(C)) if (const UInputMappingContext* M = Config->FindContext(C)) Sub->RemoveMappingContext(M, OptionsFor(C));
	for (const EUCInputContext C : Want) if (!AppliedContexts.Contains(C)) if (UInputMappingContext* M = Config->FindContext(C))
	{
		if (UEnhancedInputUserSettings* Saved = Sub->GetUserSettings(); Saved && !Saved->IsMappingContextRegistered(M)) Saved->RegisterInputMappingContext(M);
		Sub->AddMappingContext(M, UCRules::ContextPriority(static_cast<UCRules::EInputContext>(C)), OptionsFor(C));
	}
	AppliedContexts = MoveTemp(Want);
}
void AUCPlayerController::PlayerTick(float Dt)
{
	Super::PlayerTick(Dt);
	TSet<EUCInputContext> Now;
	if (const AUCCharacter* C = Cast<AUCCharacter>(GetPawn()))
	{
		const UUCCharacterMovementComponent* M = C->GetUCMovement();
		if (M->IsFreefalling() || M->IsGliding()) Now.Add(EUCInputContext::Parachute);
		else if (M->IsFalling()) Now.Add(EUCInputContext::Airborne);
		else if (M->IsInWater()) Now.Add(EUCInputContext::Swim);
	}
	if (Now.Num() == MovementContexts.Num() && Now.Includes(MovementContexts)) return;
	MovementContexts = MoveTemp(Now);
	RefreshInputContexts();
}
void AUCPlayerController::SetupInputComponent()
{
	Super::SetupInputComponent();
	UEnhancedInputComponent* E = Cast<UEnhancedInputComponent>(InputComponent);
	const UUCInputConfig* C = GetInputConfig();
	if (!E || !C) return;
	const auto On = [&](const TCHAR* Name, TFunction<void()> Fn) { if (const UInputAction* A = C->Find(Name)) E->BindActionValueLambda(A, ETriggerEvent::Started, [Fn](const FInputActionValue&) { Fn(); }); };
	On(TEXT("Menu"), [this]() { OnMenuPressed.Broadcast(); });
	On(TEXT("SpectateMenu"), [this]() { OnMenuPressed.Broadcast(); });
	On(TEXT("Map"), [this]() { OnMapPressed.Broadcast(); });
#if !UE_BUILD_SHIPPING
	On(TEXT("DebugOverlay"), [this]() { bDebugOverlay = !bDebugOverlay; });
#endif
	RefreshInputContexts();
}

void AUCPlayerController::BeginPlay()
{
	Super::BeginPlay();
	if (IsLocalController() && !UUCSettings::Get()->Appearance.IsEmpty()) ServerSubmitAppearance(UUCSettings::Get()->Appearance);
}
void AUCPlayerController::ServerSubmitAppearance_Implementation(const FString& Hex)
{
	AUCPlayerState* P = GetPlayerState<AUCPlayerState>();
	UCRules::FAppearance A;
	if (!P || !P->BackendId.IsEmpty() || Hex.Len() != UCRules::FAppearance::NumBytes * 2 || !LookLimit.Take(GetWorld()->GetTimeSeconds()) || !UCRules::FromHex(TCHAR_TO_UTF8(*Hex), A)) return;
	P->Appearance = Hex;
	OnAppearance.Broadcast();
}

UCDev::FHandler& UCDev::Handler() { static FHandler H; return H; }
bool UCDev::IsAllowed(const UWorld* World)
{
#if UE_BUILD_SHIPPING
	return false;
#else
	return World && (World->GetNetMode() == NM_Standalone || World->IsPlayInEditor() || FParse::Param(FCommandLine::Get(), TEXT("UCAllowCheats")));
#endif
}
void AUCPlayerController::ServerDevCommand_Implementation(const FString& Line)
{
#if !UE_BUILD_SHIPPING
	if (Line.Len() > 128 || !DevLimit.Take(GetWorld()->GetTimeSeconds()) || !UCDev::Handler()) return;
	if (!UCDev::IsAllowed(GetWorld())) { ClientMessage(TEXT("Developer commands are off. Start the server with -UCAllowCheats.")); return; }
	TArray<FString> Args; Line.ParseIntoArrayWS(Args);
	if (Args.IsEmpty()) return;
	const FString Reply = UCDev::Handler()(*this, Args);
	UE_LOG(LogUCCore, Display, TEXT("Dev command by player %d: %s -> %s"), PlayerState ? PlayerState->GetPlayerId() : -1, *Line, *Reply);
	ClientMessage(Reply);
#endif
}
