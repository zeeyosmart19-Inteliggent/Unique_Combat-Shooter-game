#include "UI/UCMatchHUD.h"
#include "Building/UCBuilding.h"
#include "Character/UCBodySubsystem.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Camera/UCCameraRig.h"
#include "Character/UCInputConfig.h"
#include "Combat/UCHealthComponent.h"
#include "Combat/UCWeaponComponent.h"
#include "Core/UCSettings.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/NetConnection.h"
#include "EngineUtils.h"
#include "HAL/PlatformMemory.h"
#include "Misc/App.h"
#include "Inventory/UCPickup.h"
#include "Engine/World.h"
#include "Game/UCPlayerCharacter.h"
#include "Inventory/UCInventoryComponent.h"
#include "Match/UCMatch.h"
#include "Online/UCBackend.h"
#include "Rules/Net.h"
#include "UI/UCCharacterCreator.h"
#include "World/UCInteraction.h"

static const FLinearColor Ink(.93f, .96f, .98f), Panel(.02f, .05f, .08f, .6f), HealthC(.25f, .8f, .45f), ShieldC(.25f, .6f, 1.f), StormC(.6f, .25f, .9f);

void AUCMatchHUD::Bar(float X, float Y, float W, float V, const FLinearColor& C, const FString& L)
{
	DrawRect(Panel, X, Y, W, 22); DrawRect(C, X, Y, W * FMath::Clamp(V / 100.f, 0.f, 1.f), 22); DrawText(L, Ink, X + 6, Y + 2, GEngine->GetSmallFont());
}
void AUCMatchHUD::DrawHUD()
{
	Super::DrawHUD();
	const AUCMatchGameState* GS = GetWorld()->GetGameState<AUCMatchGameState>();
	APlayerController* PC = GetOwningPlayerController();
	if (!GS || !PC || !Canvas) return;
	UFont* Small = GEngine->GetSmallFont(); UFont* Big = GEngine->GetLargeFont();
	const float W = Canvas->ClipX, H = Canvas->ClipY, CX = W / 2, CY = H / 2;
	const double Now = GS->GetServerWorldTimeSeconds();
	const int32 Left = FMath::Max(0, FMath::CeilToInt(GS->StateEndTime - Now));
	const auto Centre = [&](const FString& T, float Y, UFont* F, const FLinearColor& C = Ink) { float TW = 0, TH = 0; GetTextSize(T, TW, TH, F); DrawText(T, C, CX - TW / 2, Y, F); };
	if (!bMapBound) if (AUCPlayerController* U = Cast<AUCPlayerController>(PC)) { bMapBound = true; U->OnMapPressed.AddUObject(this, &AUCMatchHUD::ToggleMap); }
	RefreshMapData();
	if (bMapOpen) { FullMap(*GS, Now); return; }
	Minimap(*GS, Now); CompassStrip();
	DebugOverlay();
	DrawText(FString::Printf(TEXT("Alive %d"), GS->PlayersAlive), Ink, W - 240, 248, Small);
	if (GS->bHasTestBots) DrawText(TEXT("TEST SESSION WITH BOTS"), FLinearColor(1, .7f, .2f), W - 240, 290, Small);

	const AUCPlayerState* Mine = PC->GetPlayerState<AUCPlayerState>();
	switch (GS->GetState())
	{
	case UCRules::EMatchState::WaitingForPlayers: Centre(TEXT("Waiting for players"), 60, Big); break;
	case UCRules::EMatchState::Warmup: Centre(FString::Printf(TEXT("Skybarge departs in %d"), Left), 60, Big); break;
	case UCRules::EMatchState::Airship: if (!PC->GetPawn()) Centre(TEXT("Press Space or tap to jump"), 60, Big); break;
	case UCRules::EMatchState::Ended: Centre(Mine && Mine->Placement == 1 ? TEXT("VICTORY") : TEXT("MATCH OVER"), H * .25f, Big); break;
	default: break;
	}
	if (Mine)
	{
		DrawText(FString::Printf(TEXT("Eliminations %d"), Mine->Eliminations), Ink, W - 240, 268, Small);
		if (Mine->Placement > 1) Centre(FString::Printf(TEXT("You placed #%d"), Mine->Placement), H * .32f, Big);
	}
	if (GS->Storm.Phase >= 0 && GS->GetState() != UCRules::EMatchState::Ended)
	{
		const bool bMoving = Now >= GS->Storm.ShrinkStart;
		DrawText(FString::Printf(TEXT("Storm %s %ds"), bMoving ? TEXT("closing") : TEXT("moves in"), FMath::Max(0, FMath::CeilToInt((bMoving ? GS->Storm.ShrinkEnd : GS->Storm.ShrinkStart) - Now))), StormC, W - 120, 248, Small);
	}

	Touch(GetWorld()->GetDeltaSeconds());
	AUCPlayerCharacter* Me = Cast<AUCPlayerCharacter>(PC->GetPawn());
	if (!Me) { SpectatorView(); return; }
	if (GS->Storm.Phase >= 0 && UCRules::InStorm(GS->Storm.At(Now), Me->GetActorLocation().X, Me->GetActorLocation().Y)) DrawRect(FLinearColor(.35f, .1f, .6f, .22f), 0, 0, W, H);
	Bar(24, H - 80, 280, Me->Health->Shield, ShieldC, FString::Printf(TEXT("Shield %d"), FMath::CeilToInt(Me->Health->Shield)));
	Bar(24, H - 52, 280, Me->Health->Health, HealthC, FString::Printf(TEXT("Health %d"), FMath::CeilToInt(Me->Health->Health)));
	const UUCInventoryComponent& Inv = *Me->Inventory;
	for (int32 i = -1; i < Inv.Slots.Num(); ++i)
	{
		const float X = CX - 270 + (i + 1) * 90;
		const bool bActive = i == Inv.ActiveSlot;
		const FUCSlot* S = i >= 0 ? &Inv.Slots[i] : nullptr;
		const FUCItemDef* D = UCItems::Find(S ? S->ItemId : UCItems::HarvestToolId);
		DrawRect(bActive ? FLinearColor(.2f, .3f, .4f, .9f) : Panel, X, H - 80, 84, 58);
		if (!D) continue;
		if (S) DrawRect(UCItems::RarityColor(static_cast<UCRules::ERarity>(S->Rarity)), X, H - 26, 84, 4);
		DrawText(D->Name.ToString().Left(12), Ink, X + 4, H - 76, Small, .8f);
		if (S) DrawText(D->Type == EUCItemType::Weapon ? FString::Printf(TEXT("%d / %d"), S->LoadedAmmo, Inv.Ammo[static_cast<int32>(D->Ammo)]) : FString::Printf(TEXT("x%d"), S->Count), Ink, X + 4, H - 52, Small);
	}
	DrawText(FString::Printf(TEXT("Timber %d   Stone %d   Alloy %d"), Inv.Materials[0], Inv.Materials[1], Inv.Materials[2]), Ink, W - 320, H - 52, Small);
	if (Me->Build->bBuildMode)
	{
		static const TCHAR* Kinds[] = {TEXT("Wall"), TEXT("Floor"), TEXT("Ramp"), TEXT("Roof")}; static const TCHAR* Mats[] = {TEXT("Timber"), TEXT("Stone"), TEXT("Alloy")};
		Centre(FString::Printf(TEXT("BUILD  %s  %s"), Kinds[Me->Build->PieceKind % 4], Mats[Me->Build->Material % 3]), H - 120, Small);
	}
	if (Me->Weapon->bReloading) Centre(TEXT("Reloading"), CY + 50, Small);
	if (Me->Health->bUsingItem) Centre(TEXT("Using item"), CY + 50, Small);
	if (const AActor* Target = Me->Interaction->FindTarget()) if (const IUCInteractable* I = Cast<IUCInteractable>(Target))
	{
		const UUCInputSettings* Keys = UUCInputSettings::Get(PC);
		const FKey Use = Keys ? Keys->GetKey(TEXT("Interact"), false) : FKey();
		Centre(FString::Printf(TEXT("[%s] %s"), *(Use.IsValid() ? Use : EKeys::E).GetDisplayName().ToString(), *I->GetPrompt().ToString()), CY + 80, Small);
	}

	AimView(*Me);
}
void AUCMatchHUD::DebugOverlay()
{
#if !UE_BUILD_SHIPPING
	const AUCPlayerController* PC = Cast<AUCPlayerController>(GetOwningPlayerController());
	SmoothMs = FMath::Lerp(SmoothMs, FApp::GetDeltaTime() * 1000.f, 0.05f);
	if (!PC || !PC->bDebugOverlay) return;
	const AUCGameState* GS = GetWorld()->GetGameState<AUCGameState>();
	const UNetConnection* Net = PC->GetNetConnection();
	const UUCBodySubsystem* Bodies = GetWorld()->GetSubsystem<UUCBodySubsystem>();
	int32 Chars = 0, Pieces = 0, Loot = 0, All = 0;
	for (TActorIterator<AActor> It(GetWorld()); It; ++It) { ++All; if (It->IsA<AUCCharacter>()) ++Chars; else if (It->IsA<AUCBuildingPiece>()) ++Pieces; else if (It->IsA<AUCPickup>() || It->IsA<AUCLootContainer>()) ++Loot; }
	const FPlatformMemoryStats Mem = FPlatformMemory::GetStats();
	const FString Lines[] = {
		FString::Printf(TEXT("%.0f fps  %.1f ms"), 1000.f / FMath::Max(0.1f, SmoothMs), SmoothMs),
		Net && PC->PlayerState ? FString::Printf(TEXT("ping %.0f ms  loss in %.1f%% out %.1f%%"), PC->PlayerState->GetPingInMilliseconds(), Net->GetInLossPercentage().GetAvgLossPercentage() * 100.f, Net->GetOutLossPercentage().GetAvgLossPercentage() * 100.f) : FString(TEXT("local session")),
		GS ? FString::Printf(TEXT("server %.1f ms  %.0f Hz"), GS->ServerTickMs, GS->ServerFps) : FString(),
		Net ? FString::Printf(TEXT("down %.1f KB/s  up %.1f KB/s"), Net->InBytesPerSecond / 1024.f, Net->OutBytesPerSecond / 1024.f) : FString(TEXT("no network")),
		FString::Printf(TEXT("characters %d  ragdolls %d  pieces %d  loot %d  actors %d"), Chars, Bodies ? Bodies->NumSimulating() : 0, Pieces, Loot, All),
		FString::Printf(TEXT("memory %.0f MB  peak %.0f MB"), Mem.UsedPhysical / 1048576.0, Mem.PeakUsedPhysical / 1048576.0)};
	DrawRect(Panel, 16, 16, 420, 18 * UE_ARRAY_COUNT(Lines) + 10);
	for (int32 i = 0; i < UE_ARRAY_COUNT(Lines); ++i) DrawText(Lines[i], Ink, 24, 20 + i * 18, GEngine->GetSmallFont());
#endif
}
void AUCMatchHUD::Touch(float Dt)
{
	if (!FPlatformMisc::SupportsTouchInput()) return;
	APlayerController* PC = GetOwningPlayerController();
	AUCPlayerCharacter* Me = Cast<AUCPlayerCharacter>(PC->GetPawn());
	const float W = Canvas->ClipX, H = Canvas->ClipY, R = H * .06f;
	struct FButton { FVector2D At; const TCHAR* Label; };
	const FButton Buttons[] = {{{W * .90f, H * .62f}, TEXT("Fire")}, {{W * .82f, H * .80f}, TEXT("Jump")}, {{W * .93f, H * .80f}, TEXT("Crouch")}, {{W * .80f, H * .58f}, TEXT("Aim")}, {{W * .72f, H * .72f}, TEXT("Reload")}, {{W * .66f, H * .56f}, TEXT("Use")}, {{W * .72f, H * .42f}, TEXT("Build")}, {{W * .30f, H * .62f}, TEXT("Sprint")}};
	uint32 Down = 0; bool bMoveSeen = false, bLookSeen = false;
	for (int32 f = 0; f < 5; ++f)
	{
		float X = 0, Y = 0; bool bOn = false;
		PC->GetInputTouchState(static_cast<ETouchIndex::Type>(f), X, Y, bOn);
		if (!bOn) continue;
		const FVector2D P(X, Y);
		int32 Hit = -1;
		if (f != MoveFinger && f != LookFinger) for (int32 b = 0; b < UE_ARRAY_COUNT(Buttons); ++b) if (FVector2D::Distance(P, Buttons[b].At) < R * 1.2f) Hit = b;
		if (Hit >= 0) { Down |= 1u << Hit; continue; }
		if (!Me) { if (AUCMatchPlayerController* M = Cast<AUCMatchPlayerController>(PC)) if (ButtonsDown == 0) M->ServerLeaveAirship(); Down |= 1u << 31; continue; }
		if (f == MoveFinger || (MoveFinger < 0 && X < W * .4f))
		{
			if (MoveFinger != f) { MoveFinger = f; MoveOrigin = P; }
			bMoveSeen = true;
			const UCRules::FStick S = UCRules::TouchStick(P.X - MoveOrigin.X, P.Y - MoveOrigin.Y, H * .13f);
			const FRotationMatrix M(FRotator(0, PC->GetControlRotation().Yaw, 0));
			Me->AddMovementInput(M.GetUnitAxis(EAxis::X), -S.Y); Me->AddMovementInput(M.GetUnitAxis(EAxis::Y), S.X);
			DrawRect(FLinearColor(1, 1, 1, .25f), P.X - R / 2, P.Y - R / 2, R, R);
		}
		else if (f == LookFinger || LookFinger < 0)
		{
			if (LookFinger != f) { LookFinger = f; LookLast = P; }
			bLookSeen = true;
			const FVector2D Moved = P - LookLast; const float Assist = Me->ApplyAimAssist(FMath::Min(1.0, Moved.Size() / 8.0), Dt);   // only while the finger moves
			const float S = Assist * (Me->bIsAiming ? UUCSettings::Get()->AdsSensitivity * Me->CameraRig->GetZoomSensitivity() : 1.f) * UUCSettings::Get()->TouchLookSensitivity * 110.f / H;   // degrees per screen height, resolution independent
			FRotator C = PC->GetControlRotation();
			C.Yaw += (P.X - LookLast.X) * S; C.Pitch = FMath::Clamp(FRotator::NormalizeAxis(C.Pitch) - (P.Y - LookLast.Y) * S, -80.f, 80.f);
			PC->SetControlRotation(C); LookLast = P;
		}
	}
	if (!bMoveSeen) MoveFinger = -1;
	if (!bLookSeen) LookFinger = -1;
	for (int32 b = 0; b < UE_ARRAY_COUNT(Buttons); ++b) { DrawRect((Down >> b) & 1 ? FLinearColor(1, 1, 1, .4f) : FLinearColor(1, 1, 1, .15f), Buttons[b].At.X - R, Buttons[b].At.Y - R, R * 2, R * 2); DrawText(Buttons[b].Label, Ink, Buttons[b].At.X - R * .8f, Buttons[b].At.Y - 8, GEngine->GetSmallFont()); }
	if (Me)
	{
		const uint32 Pressed = Down & ~ButtonsDown, Released = ButtonsDown & ~Down;
		if (Pressed & 1) Me->FirePressed();
		if (Released & 1) Me->FireReleased();
		Me->TouchAction(Pressed >> 1 & 0x7F, Released >> 1 & 0x7F);
		if (Me->GetUCMovement()->IsInWater()) { if (Down & 2) { Me->AddMovementInput(FVector::UpVector, 1.f); } if (Down & 4) Me->AddMovementInput(FVector::UpVector, -1.f); }   // up and down
	}
	ButtonsDown = Down;
}
void AUCMatchHUD::UCLogin(const FString& Name) { if (UUCBackendClient* B = GetGameInstance()->GetSubsystem<UUCBackendClient>()) B->UCLogin(Name); }
void AUCMatchHUD::UCQueue(const FString& Mode) { if (UUCBackendClient* B = GetGameInstance()->GetSubsystem<UUCBackendClient>()) B->UCQueue(Mode); }
void AUCMatchHUD::UCCreator() { UUCCharacterCreator::Open(Cast<AUCPlayerController>(GetOwningPlayerController())); }
