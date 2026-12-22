// UNIQUE COMBAT - Phases 05, 08. The part of the HUD around the crosshair, and the spectator line. CLIENT-ONLY.
#include "Camera/UCCameraManager.h"
#include "Camera/UCCameraRig.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Combat/UCHealthComponent.h"
#include "Combat/UCThrown.h"
#include "Combat/UCWeaponComponent.h"
#include "Core/UCSettings.h"
#include "Engine/Canvas.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "Game/UCPlayerCharacter.h"
#include "GameFramework/PlayerState.h"
#include "HAL/IConsoleManager.h"
#include "Inventory/UCInventoryComponent.h"
#include "Match/UCMatch.h"
#include "UI/UCMatchHUD.h"
#include "Vehicles/UCVehicle.h"
#include "World/UCInteraction.h"
static const FLinearColor AimInk(.93f, .96f, .98f), AimEnemy(1.f, .35f, .25f), AimFriend(.35f, .8f, 1.f), AimWarn(1.f, .7f, .2f);
#if !UE_BUILD_SHIPPING
static TAutoConsoleVariable<int32> CVarWeaponDebug(TEXT("uc.WeaponDebug"), 0, TEXT("1: spread, recoil picture and last damage of the weapon in hand"));
#endif

void AUCMatchHUD::AimView(AUCPlayerCharacter& Me)
{
	APlayerController* PC = GetOwningPlayerController(); const float W = Canvas->ClipX, H = Canvas->ClipY, CX = W / 2, CY = H / 2; const double Now = GetWorld()->GetTimeSeconds(); UFont* Small = GEngine->GetSmallFont();
	const FUCItemDef* D = Me.Inventory->GetActiveItem(); UUCWeaponComponent& Gun = *Me.Weapon; const bool bGun = D && D->Type == EUCItemType::Weapon;
	const float FovTan = FMath::Tan(FMath::DegreesToRadians(PC->PlayerCameraManager ? PC->PlayerCameraManager->GetFOVAngle() * .5f : 45.f)); const auto Pixels = [&](float Deg) { return CX * FMath::Tan(FMath::DegreesToRadians(Deg)) / FovTan; };
	const auto Centre = [&](const FString& T, float Y, const FLinearColor& C) { float TW = 0, TH = 0; GetTextSize(T, TW, TH, Small); DrawText(T, C, CX - TW / 2, Y, Small); };
	float X = CX, Y = CY;

	// Who is under the crosshair? Ten times a second is enough for a colour.
	if (Now > NextUnder)
	{
		NextUnder = Now + 0.1; UnderColor = AimInk; FVector Cam; FRotator R; PC->GetPlayerViewPoint(Cam, R); FHitResult Hit; FCollisionQueryParams Q(SCENE_QUERY_STAT(UCReticle), false, &Me); const double Reach = bGun ? D->Weapon.Range : 3000.0;
		FCollisionObjectQueryParams Types; for (const ECollisionChannel C : {ECC_Pawn, ECC_WorldStatic, ECC_WorldDynamic, ECC_Vehicle}) Types.AddObjectTypesToQuery(C);
		if (GetWorld()->LineTraceSingleByObjectType(Hit, Cam, Cam + R.Vector() * Reach, Types, Q)) if (const AUCCharacter* Other = Cast<AUCCharacter>(Hit.GetActor()); Other && !AUCThrown::IsSmoked(GetWorld(), Cam, Hit.ImpactPoint)) UnderColor = AUCPlayerState::AreTeammates(&Me, Other) ? AimFriend : AimEnemy;
	}
	if (Me.CameraRig->IsScoped())
	{
		// The picture drifts with the breath; the shot goes to the middle of the drifting cross, because the view itself moves with it.
		const float Calm = Me.bIsCrouched ? 0.5f : 1.f, Busy = Me.GetVelocity().Size2D() > 50.0 ? 2.5f : 1.f; const float R = H * .46f; const FLinearColor Black(0, 0, 0, 1);
		DrawRect(Black, 0, 0, CX - R, H); DrawRect(Black, CX + R, 0, W - CX - R, H);
		for (int32 i = 0; i < 48; ++i) { const float A0 = i * PI / 24, A1 = (i + 1) * PI / 24; for (int32 k = 0; k < 10; ++k) { const float Q0 = R + k * H * .012f; DrawLine(CX + FMath::Cos(A0) * Q0, CY + FMath::Sin(A0) * Q0, CX + FMath::Cos(A1) * Q0, CY + FMath::Sin(A1) * Q0, Black, H * .014f); } }
		const FLinearColor Line(0, 0, 0, .85f); DrawLine(CX - R, CY, CX - 12, CY, Line, 2); DrawLine(CX + 12, CY, CX + R, CY, Line, 2); DrawLine(CX, CY + 12, CX, CY + R, Line, 2); DrawLine(CX, CY - R, CX, CY - 12, Line, 1);
		for (int32 i = 1; i <= 4; ++i) DrawLine(CX - 10 + i, CY + R * .12f * i, CX + 10 - i, CY + R * .12f * i, Line, 2);
		DrawRect(UnderColor, CX - 1.5f, CY - 1.5f, 3, 3); Me.SetScopeSway(0.10f * Calm * Busy);
		DrawText(FString::Printf(TEXT("%.0fx"), Me.CameraRig->GetZoom()), AimInk, CX + R * .62f, CY + R * .62f, Small);
	}
	else
	{
		Me.SetScopeSway(0.f); const bool bDot = bGun && Me.CameraRig->GetAdsAlpha() > .85f && D->Weapon.Pellets == 1; const float G = 4.f + Pixels(Gun.GetSpreadDeg());
		if (bDot) DrawRect(UnderColor, X - 2, Y - 2, 4, 4);
		else if (bGun && D->Weapon.Pellets > 1) for (int32 i = 0; i < 24; ++i) { const float A0 = i * PI / 12, A1 = (i + .6f) * PI / 12; DrawLine(X + FMath::Cos(A0) * G, Y + FMath::Sin(A0) * G, X + FMath::Cos(A1) * G, Y + FMath::Sin(A1) * G, UnderColor, 2); }
		else { DrawLine(X - G - 8, Y, X - G, Y, UnderColor, 2); DrawLine(X + G, Y, X + G + 8, Y, UnderColor, 2); DrawLine(X, Y - G - 8, X, Y - G, UnderColor, 2); DrawLine(X, Y + G, X, Y + G + 8, UnderColor, 2); }
	}
	// Hit marker: four strokes that fade. Larger for a head, red when it was the last hit. Shape and colour both change.
	if (const double Age = Now - Gun.LastHitTime; Age < .35)
	{
		const float A = 1.f - Age / .35, S = Gun.bLastHitElimination ? 20 : Gun.bLastHitHead ? 16 : 11, G = 6 + 4 * (1 - A); FLinearColor C = Gun.bLastHitElimination ? AimEnemy : Gun.bLastHitShield ? AimFriend : Gun.bLastHitHead ? AimWarn : AimInk; C.A = A;
		for (const FVector2D K : {FVector2D(1, 1), FVector2D(1, -1), FVector2D(-1, 1), FVector2D(-1, -1)}) DrawLine(X + K.X * G, Y + K.Y * G, X + K.X * (G + S), Y + K.Y * (G + S), C, Gun.bLastHitElimination ? 4 : 2.5f);
		if (Gun.LastHitDamage > 0) DrawText(FString::FromInt(Gun.LastHitDamage), C, X + 26, Y - 34, Small, 1.2f);
	}
	if (bGun)
	{
		const int32 Ammo = Gun.GetShownAmmo(), Reserve = Me.Inventory->Ammo[static_cast<int32>(D->Ammo)]; const bool bLow = Ammo <= FMath::Max(1, D->Weapon.MagazineSize / 4);
		DrawText(FString::Printf(TEXT("%d"), Ammo), bLow ? AimWarn : AimInk, W - 320, H - 100, GEngine->GetLargeFont()); DrawText(FString::Printf(TEXT("/ %d"), Reserve), AimInk, W - 262, H - 88, Small);
		if (!Gun.bReloading && bLow) Centre(Ammo + Reserve == 0 ? TEXT("NO AMMUNITION") : Ammo == 0 ? TEXT("EMPTY") : TEXT("LOW AMMUNITION"), CY + 50, AimWarn);
	}
	if (const AUCVehicle* V = Me.GetRide())
	{
		const double Kmh = V->GetVelocity().Size2D() * 0.036, Full = V->Tuning().Health; DrawText(FString::Printf(TEXT("%.0f km/h"), Kmh), AimInk, W - 320, H - 170, GEngine->GetLargeFont());
		DrawRect(FLinearColor(0, 0, 0, .5f), W - 320, H - 138, 180, 8); DrawRect(V->Health < Full * .3 ? AimEnemy : AimInk, W - 320, H - 138, 180 * FMath::Clamp(V->Health / Full, 0.0, 1.0), 8);
		DrawText(Me.GetSeat() == 0 ? TEXT("[E] Leave   [Q] Change seat   [Space] Handbrake") : TEXT("[E] Leave   [Q] Change seat   Passengers may shoot"), AimInk, W - 320, H - 126, Small, .85f);
	}
	// Anything that has to be held: opening a safe, a fuse, a hammer swing.
	const float Hold = FMath::Max(Me.Interaction->GetHoldProgress(), Gun.GetHoldProgress());
	if (Hold > 0.f) { DrawRect(FLinearColor(0, 0, 0, .5f), CX - 60, CY + 104, 120, 8); DrawRect(Hold > .8f && D && D->Throw ? AimEnemy : AimInk, CX - 60, CY + 104, 120 * Hold, 8); }
	const TArray<FVector> Arc = Gun.GetThrowArc();
	for (int32 i = 1; i < Arc.Num(); ++i) { const FVector A = Canvas->Project(Arc[i - 1]), B = Canvas->Project(Arc[i]); if (A.Z > 0 && B.Z > 0) DrawLine(A.X, A.Y, B.X, B.Y, FLinearColor(1, 1, 1, .7f - .5f * i / Arc.Num()), 2); }
	// Flash. The gentle version is dark, for people who cannot take bright light.
	if (Now < Me.FlashUntil) { const float A = Me.FlashStrength * FMath::Clamp((Me.FlashUntil - Now) / (Me.FlashSeconds * .6), 0.0, 1.0); DrawRect(UUCSettings::Get()->bReduceMotion ? FLinearColor(.05f, .05f, .08f, A * .9f) : FLinearColor(1, 1, 1, A), 0, 0, W, H); }
	if (Me.IsStunned()) Centre(TEXT("HELD"), CY - 80, AimWarn);
#if !UE_BUILD_SHIPPING
	if (!bGun || !CVarWeaponDebug.GetValueOnGameThread()) return;
	// Where 300 pellets or shots would go, the recoil pattern, and the numbers.
	const float S = Gun.GetSpreadDeg(); for (uint32 i = 0; i < 300; ++i) { const UCRules::FSpreadOffset O = UCRules::SpreadOffset(i / D->Weapon.Pellets, i % D->Weapon.Pellets, D->Weapon.Pellets, S); DrawRect(FLinearColor(1, .5f, .1f, .5f), CX + Pixels(O.X), CY - Pixels(O.Y), 2, 2); }
	float PX = W - 160, PY = H * .6f; for (int32 i = 0; i < FMath::Min(30, D->Weapon.MagazineSize); ++i) { const UCRules::FKick K = UCRules::RecoilKick(D->Weapon, D->Id, i, 0, 1, false); const float NX = PX + K.Side * 14, NY = PY - K.Up * 14; DrawLine(PX, PY, NX, NY, FLinearColor(1, .3f, .2f), 2); PX = NX; PY = NY; }
	const float Shots = FMath::CeilToFloat(200.f / (D->Weapon.Damage * D->Weapon.Pellets)), Dps = D->Weapon.Damage * D->Weapon.Pellets / UCRules::FireInterval(D->Weapon);
	DrawText(FString::Printf(TEXT("%s\nspread %.2f deg\n%.0f damage a second\n200 points: %.0f shots, %.2f s"), *D->Name.ToString(), S, Dps, Shots, (Shots - 1) * UCRules::FireInterval(D->Weapon)), AimInk, W - 320, H * .3f, Small);
#endif
}
void AUCMatchHUD::SpectatorView()
{
	const AUCMatchPlayerController* PC = Cast<AUCMatchPlayerController>(GetOwningPlayerController()); const AUCCameraManager* Cam = PC ? Cast<AUCCameraManager>(PC->PlayerCameraManager) : nullptr; if (!Cam || !PC->IsSpectating()) return;
	UFont* Small = GEngine->GetSmallFont(); const float CX = Canvas->ClipX / 2, H = Canvas->ClipY; const auto Centre = [&](const FString& T, float Y, const FLinearColor& C) { float TW = 0, TH = 0; GetTextSize(T, TW, TH, Small); DrawText(T, C, CX - TW / 2, Y, Small); };
	const APawn* Seen = Cast<APawn>(PC->GetViewTarget());
	if (Cam->IsKillcam()) { Centre(TEXT("ELIMINATED  -  their view, seconds before"), H * .12f, AimWarn); Centre(TEXT("[Space or tap] Skip"), H * .12f + 22, AimInk); return; }
	static const TCHAR* Views[] = {TEXT("Follow"), TEXT("First person"), TEXT("Overhead"), TEXT("Free camera")};
	if (Seen && Seen->GetPlayerState())
	{
		const UUCHealthComponent* Hp = Seen->FindComponentByClass<UUCHealthComponent>(); const UUCInventoryComponent* Inv = Seen->FindComponentByClass<UUCInventoryComponent>(); const FUCItemDef* D = Inv ? UCItems::Find(Inv->HeldItem) : nullptr;
		Centre(FString::Printf(TEXT("Watching %s"), *Seen->GetPlayerState()->GetPlayerName()), H - 120, AimInk);
		Centre(FString::Printf(TEXT("Health %d   Shield %d   %s   %.0f ms"), Hp ? FMath::CeilToInt(Hp->Health) : 0, Hp ? FMath::CeilToInt(Hp->Shield) : 0, D ? *D->Name.ToString() : TEXT("-"), Seen->GetPlayerState()->GetPingInMilliseconds()), H - 98, AimInk);
	}
	Centre(FString::Printf(TEXT("%s   [left / right button] player   [V] view"), Views[FMath::Clamp(static_cast<int32>(Cam->Mode), 0, 3)]), H - 70, FLinearColor(1, 1, 1, .7f));
}
