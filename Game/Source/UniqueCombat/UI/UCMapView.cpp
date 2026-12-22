// UNIQUE COMBAT - Phase 06. Minimap, full map and compass strip of the canvas HUD. Enemy positions are never drawn: the code has no path to them.
#include "UI/UCMatchHUD.h"
#include "Character/UCInputConfig.h"
#include "CanvasItem.h"
#include "Core/UCSettings.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "Match/UCMarkers.h"
#include "Match/UCMatch.h"
#include "Misc/PackageName.h"
#include "Rules/Layout.h"

static const FLinearColor MapInk(.93f, .96f, .98f), MapStorm(.6f, .25f, .9f), MapMe(1.f, .8f, .2f);
static FLinearColor MarkerColor(UCRules::EMarker K) { return K == UCRules::EMarker::Danger ? FLinearColor(1.f, .3f, .2f) : K == UCRules::EMarker::Loot ? FLinearColor(1.f, .85f, .3f) : FLinearColor(.35f, .85f, 1.f); }
static FLinearColor TeamColor(int32 Id) { static const FLinearColor C[] = {{.3f, .8f, 1.f}, {.5f, 1.f, .5f}, {1.f, .6f, .9f}, {1.f, .75f, .35f}}; return C[FMath::Abs(Id) % 4]; }

void AUCMatchHUD::RefreshMapData()
{
	// Ten times a second. Positions are drawn every frame from this list.
	const double Now = GetWorld()->GetTimeSeconds();
	if (Now < NextMapData) return;
	NextMapData = Now + 0.1; Team.Reset();
	const APlayerController* PC = GetOwningPlayerController(); const AUCPlayerState* Me = PC->GetPlayerState<AUCPlayerState>(); const AGameStateBase* GS = GetWorld()->GetGameState();
	if (!Me || !GS || Me->TeamId == INDEX_NONE) return;
	for (const APlayerState* S : GS->PlayerArray) if (const AUCPlayerState* U = Cast<AUCPlayerState>(S); U && U != Me && U->TeamId == Me->TeamId) if (const APawn* P = U->GetPawn()) Team.Add({P->GetActorLocation(), P->GetActorRotation().Yaw, U->GetPlayerId()});
}
void AUCMatchHUD::DrawMap(const AUCMatchGameState& GS, double ServerNow, const UCRules::FMapView& V, float X0, float Y0, float S, bool bFull)
{
	const auto At = [&](double X, double Y) { const UCRules::FPoint2 P = V.ToMap(X, Y); return FVector2D(X0 + P.X * S, Y0 + P.Y * S); };
	const auto In = [&](const FVector2D& P) { return P.X >= X0 && P.X <= X0 + S && P.Y >= Y0 && P.Y <= Y0 + S; };
	const auto Line = [&](const FVector2D& A, const FVector2D& B, const FLinearColor& C, float T) { if (In(A) && In(B)) DrawLine(A.X, A.Y, B.X, B.Y, C, T); };
	const AActor* Seen = GetOwningPlayerController()->GetViewTarget();
	const bool bBelow = Seen && Seen->GetActorLocation().Z < -300.0;
	static bool bTried = false; if (!bTried) { bTried = true; if (FPackageName::DoesPackageExist(TEXT("/Game/UC/UI/T_AureliaMap"))) MapPicture = LoadObject<UTexture2D>(nullptr, TEXT("/Game/UC/UI/T_AureliaMap.T_AureliaMap")); }
	if (MapPicture && MapPicture->GetResource() && !bBelow)
	{
		const auto Uv = [&](double MX, double MY) { const UCRules::FPoint2 W = V.ToWorld(MX, MY); return FVector2D(W.X / UCRules::WorldWidth + .5, W.Y / UCRules::WorldWidth + .5); };
		const FVector2D P[] = {{X0, Y0}, {X0 + S, Y0}, {X0 + S, Y0 + S}, {X0, Y0 + S}}, T[] = {Uv(0, 0), Uv(1, 0), Uv(1, 1), Uv(0, 1)};
		for (int32 i = 0; i < 2; ++i) { FCanvasTriangleItem Tri(P[0], P[i + 1], P[i + 2], T[0], T[i + 1], T[i + 2], MapPicture->GetResource()); Tri.SetColor(FLinearColor(1, 1, 1, bFull ? 1.f : .9f)); Canvas->DrawItem(Tri); }
	}
	else
	{
		DrawRect(bBelow ? FLinearColor(.06f, .07f, .09f, .9f) : FLinearColor(.12f, .28f, .2f, .85f), X0, Y0, S, S);
		if (!bBelow) for (int32 i = 1; i < UE_ARRAY_COUNT(UCRules::WorldRoads); ++i) if (!UCRules::WorldRoads[i].bBreak) Line(At(UCRules::WorldRoads[i - 1].X, UCRules::WorldRoads[i - 1].Y), At(UCRules::WorldRoads[i].X, UCRules::WorldRoads[i].Y), FLinearColor(.6f, .6f, .58f, .8f), bFull ? 2.f : 1.f);
		if (!bBelow) for (int32 i = 1; i < UE_ARRAY_COUNT(UCRules::WorldRiver); ++i) Line(At(UCRules::WorldRiver[i - 1].X, UCRules::WorldRiver[i - 1].Y), At(UCRules::WorldRiver[i].X, UCRules::WorldRiver[i].Y), FLinearColor(.25f, .6f, .75f), bFull ? 4.f : 2.f);
	}
	if (bBelow)   // the tunnel level
	{
		for (const UCRules::FTunnelLink& L : UCRules::TunnelLinks) if (FCString::Stricmp(UTF8_TO_TCHAR(L.Kind), TEXT("secret"))) Line(At(UCRules::TunnelNodes[L.A].X, UCRules::TunnelNodes[L.A].Y), At(UCRules::TunnelNodes[L.B].X, UCRules::TunnelNodes[L.B].Y), FLinearColor(.5f, .6f, .65f), 3.f);
		for (const UCRules::FTunnelNode& N : UCRules::TunnelNodes) { if (!FCString::Stricmp(UTF8_TO_TCHAR(N.Kind), TEXT("vault"))) continue; const FVector2D M = At(N.X, N.Y); if (!In(M)) continue; DrawRect(FLinearColor(.65f, .75f, .8f), M.X - 4, M.Y - 4, 8, 8); if (bFull) DrawText(UTF8_TO_TCHAR(N.Name), MapInk, M.X + 7, M.Y - 8, GEngine->GetSmallFont()); }
	}
	else for (const UCRules::FWorldPoi& P : UCRules::WorldPois) { const FVector2D M = At(P.X, P.Y); if (!In(M)) continue; if (bFull) { float TW = 0, TH = 0; GetTextSize(UTF8_TO_TCHAR(P.Name), TW, TH, GEngine->GetSmallFont()); DrawText(UTF8_TO_TCHAR(P.Name), MapInk, M.X - TW / 2, M.Y - TH / 2, GEngine->GetSmallFont()); } else DrawRect(MapInk, M.X - 2, M.Y - 2, 4, 4); }
	const auto Ring = [&](double X, double Y, double R, const FLinearColor& C) { FVector2D Was = At(X + R, Y); for (int32 i = 1; i <= 72; ++i) { const double A = i * UE_TWO_PI / 72; const FVector2D P = At(X + FMath::Cos(A) * R, Y + FMath::Sin(A) * R); Line(Was, P, C, 2.f); Was = P; } };
	if (GS.Storm.Phase >= 0) { const UCRules::FCircle C = GS.Storm.At(ServerNow); Ring(C.X, C.Y, C.R, MapStorm); Ring(GS.Storm.To.X, GS.Storm.To.Y, GS.Storm.ToR, MapInk); if (Seen && FVector2D::Distance(FVector2D(Seen->GetActorLocation()), GS.Storm.To) > GS.Storm.ToR) Line(At(Seen->GetActorLocation().X, Seen->GetActorLocation().Y), At(GS.Storm.To.X, GS.Storm.To.Y), FLinearColor(1, 1, 1, .35f), 1.f); }
	// Markers and team members stay on the edge when they are outside the window.
	const auto Edge = [&](FVector2D P) { return FVector2D(FMath::Clamp(P.X, X0 + 5, X0 + S - 5), FMath::Clamp(P.Y, Y0 + 5, Y0 + S - 5)); };
	const auto Arrow = [&](const FVector2D& P, double WorldYaw, const FLinearColor& C, float R) { const double A = FMath::DegreesToRadians(WorldYaw - V.Yaw); const auto Tip = [&](double O, double L) { return FVector2D(P.X + FMath::Cos(A + O) * L, P.Y + FMath::Sin(A + O) * L); }; FCanvasTriangleItem T(Tip(0, R * 1.5f), Tip(2.4, R), Tip(-2.4, R), GWhiteTexture); T.SetColor(C); Canvas->DrawItem(T); };
	if (const UUCMarkerComponent* M = GetOwningPlayerController()->FindComponentByClass<UUCMarkerComponent>()) { const double Now = GetWorld()->GetTimeSeconds(); for (const UCRules::FMarker& K : M->Markers.List) { if (K.Until <= Now) continue; const FVector2D P = Edge(At(K.X, K.Y)); DrawRect(FLinearColor::Black, P.X - 5, P.Y - 5, 10, 10); DrawRect(MarkerColor(K.Kind), P.X - 4, P.Y - 4, 8, 8); DrawRect(TeamColor(K.Player), P.X - 4, P.Y + 6, 8, 2); } }
	for (const FMate& T : Team) Arrow(Edge(At(T.At.X, T.At.Y)), T.Yaw, TeamColor(T.Id), 5.f);
	if (Seen) Arrow(Edge(At(Seen->GetActorLocation().X, Seen->GetActorLocation().Y)), GetOwningPlayerController()->GetControlRotation().Yaw, MapMe, 6.f);
}
void AUCMatchHUD::Minimap(const AUCMatchGameState& GS, double Now)
{
	const float S = FMath::Clamp(Canvas->ClipY * .22f, 160.f, 300.f);
	UCRules::FMapView V; V.Width = 40000;
	if (const AActor* T = GetOwningPlayerController()->GetViewTarget()) { V.X = T->GetActorLocation().X; V.Y = T->GetActorLocation().Y; }
	if (UUCSettings::Get()->bRotateMinimap) V.Yaw = GetOwningPlayerController()->GetControlRotation().Yaw + 90.0;
	DrawMap(GS, Now, V, Canvas->ClipX - S - 20, 20, S, false);
}
void AUCMatchHUD::ToggleMap()
{
	AUCPlayerController* PC = Cast<AUCPlayerController>(GetOwningPlayerController());
	if (!PC) return;
	bMapOpen = !bMapOpen;
	if (bMapOpen) { PC->PushInputContext(EUCInputContext::UI); MapWindow = UCRules::FMapView(); } else PC->PopInputContext(EUCInputContext::UI);
	PC->SetShowMouseCursor(bMapOpen);
	if (bMapOpen) { FInputModeGameAndUI M; M.SetHideCursorDuringCapture(false); PC->SetInputMode(M); } else PC->SetInputMode(FInputModeGameOnly());
}
void AUCMatchHUD::FullMap(const AUCMatchGameState& GS, double Now)
{
	APlayerController* PC = GetOwningPlayerController();
	const float S = FMath::Min(Canvas->ClipX, Canvas->ClipY) * .9f, X0 = (Canvas->ClipX - S) / 2, Y0 = (Canvas->ClipY - S) / 2;
	DrawRect(FLinearColor(0, 0, 0, .7f), 0, 0, Canvas->ClipX, Canvas->ClipY);
	DrawMap(GS, Now, MapWindow, X0, Y0, S, true);
	DrawText(TEXT("Click: marker   Right click: danger   Middle click: clear   Wheel: zoom   Drag: move   M: close"), MapInk, X0, Y0 + S + 4, GEngine->GetSmallFont());
	UUCMarkerComponent* Marks = PC->FindComponentByClass<UUCMarkerComponent>();
	const auto Mark = [&](double MX, double MY, uint8 Kind) { if (!Marks || MX < 0 || MX > 1 || MY < 0 || MY > 1) return; const UCRules::FPoint2 W = MapWindow.ToWorld(MX, MY); Marks->ServerMark(FVector(W.X, W.Y, 0), Kind); };
	const float Dt = GetWorld()->GetDeltaSeconds();
	// Gamepad: the stick moves the map under a cross in the middle.
	const FVector2D Stick(PC->GetInputAnalogKeyState(EKeys::Gamepad_LeftX), PC->GetInputAnalogKeyState(EKeys::Gamepad_LeftY));
	if (Stick.Size() > .2) { MapWindow.X += Stick.X * MapWindow.Width * Dt; MapWindow.Y -= Stick.Y * MapWindow.Width * Dt; MapWindow.Clamp(); DrawLine(X0 + S / 2 - 8, Y0 + S / 2, X0 + S / 2 + 8, Y0 + S / 2, MapInk, 2); DrawLine(X0 + S / 2, Y0 + S / 2 - 8, X0 + S / 2, Y0 + S / 2 + 8, MapInk, 2); }
	if (PC->WasInputKeyJustPressed(EKeys::Gamepad_FaceButton_Bottom)) Mark(.5, .5, 0);
	if (PC->WasInputKeyJustPressed(EKeys::Gamepad_FaceButton_Left)) Mark(.5, .5, 1);
	if (PC->WasInputKeyJustPressed(EKeys::Escape) || PC->WasInputKeyJustPressed(EKeys::M) || PC->WasInputKeyJustPressed(EKeys::Gamepad_FaceButton_Right) || PC->WasInputKeyJustPressed(EKeys::Gamepad_Special_Left)) { ToggleMap(); return; }
	// Touch: tap to mark, drag to move, two fingers to zoom.
	float AX = 0, AY = 0, BX = 0, BY = 0; bool bA = false, bB = false;
	PC->GetInputTouchState(ETouchIndex::Touch1, AX, AY, bA); PC->GetInputTouchState(ETouchIndex::Touch2, BX, BY, bB);
	if (bA && bB) { const float D = FVector2D::Distance({AX, AY}, {BX, BY}); if (PinchWas > 10.f && D > 10.f) MapWindow.Zoom(PinchWas / D, ((AX + BX) / 2 - X0) / S, ((AY + BY) / 2 - Y0) / S); PinchWas = D; MapMoved = 1000.f; return; }
	PinchWas = 0.f;
	float MX = 0, MY = 0; const bool bMouse = PC->GetMousePosition(MX, MY);
	if (!bMouse && !bA && !bMapDrag) return;
	if (bA) { MX = AX; MY = AY; }
	const bool bDown = bA || PC->IsInputKeyDown(EKeys::LeftMouseButton);
	if (PC->WasInputKeyJustPressed(EKeys::MouseScrollUp)) MapWindow.Zoom(.8, (MX - X0) / S, (MY - Y0) / S);
	if (PC->WasInputKeyJustPressed(EKeys::MouseScrollDown)) MapWindow.Zoom(1.25, (MX - X0) / S, (MY - Y0) / S);
	if (PC->WasInputKeyJustPressed(EKeys::RightMouseButton)) Mark((MX - X0) / S, (MY - Y0) / S, 1);
	if (PC->WasInputKeyJustPressed(EKeys::MiddleMouseButton) && Marks) Marks->ServerClear();
	if (bDown && !bMapDrag) { MapMoved = 0.f; MapLast = {MX, MY}; }
	else if (bDown) { const FVector2D D = FVector2D(MX, MY) - MapLast; MapMoved += D.Size(); if (MapMoved > 8.f) { MapWindow.X -= D.X / S * MapWindow.Width; MapWindow.Y -= D.Y / S * MapWindow.Width; MapWindow.Clamp(); } MapLast = {MX, MY}; }
	else if (bMapDrag && MapMoved <= 8.f) Mark((MapLast.X - X0) / S, (MapLast.Y - Y0) / S, 0);
	bMapDrag = bDown;
}
void AUCMatchHUD::CompassStrip()
{
	if (!UUCSettings::Get()->bCompass) return;
	const APlayerController* PC = GetOwningPlayerController(); const double Face = UCRules::Compass(PC->GetControlRotation().Yaw);
	const float W = FMath::Min(520.f, Canvas->ClipX * .4f), X0 = (Canvas->ClipX - W) / 2, Y = 12.f; DrawRect(FLinearColor(0, 0, 0, .35f), X0, Y, W, 26);
	const auto Place = [&](double Bearing, float& X) { const double D = UCRules::TurnTo(Face, Bearing); X = X0 + W / 2 + D / 90.0 * W / 2; return FMath::Abs(D) < 88.0; };
	static const TCHAR* Names[] = {TEXT("N"), TEXT("NE"), TEXT("E"), TEXT("SE"), TEXT("S"), TEXT("SW"), TEXT("W"), TEXT("NW")}; float X = 0;
	for (int32 D = 0; D < 360; D += 15) if (Place(D, X)) { if (D % 45) DrawLine(X, Y + 16, X, Y + 24, MapInk, 1.f); else { float TW = 0, TH = 0; GetTextSize(Names[D / 45], TW, TH, GEngine->GetSmallFont()); DrawText(Names[D / 45], MapInk, X - TW / 2, Y + 5, GEngine->GetSmallFont()); } }
	const AActor* T = PC->GetViewTarget(); const UUCMarkerComponent* M = PC->FindComponentByClass<UUCMarkerComponent>(); if (!T || !M) return;
	for (const UCRules::FMarker& K : M->Markers.List) { const FVector2D D(K.X - T->GetActorLocation().X, K.Y - T->GetActorLocation().Y); if (K.Until > GetWorld()->GetTimeSeconds() && Place(UCRules::Compass(FMath::RadiansToDegrees(FMath::Atan2(D.Y, D.X))), X)) { DrawRect(MarkerColor(K.Kind), X - 4, Y + 28, 8, 8); DrawText(FString::Printf(TEXT("%d m"), FMath::RoundToInt(D.Size() / 100.0)), MapInk, X - 12, Y + 38, GEngine->GetSmallFont(), .8f); } }
}
