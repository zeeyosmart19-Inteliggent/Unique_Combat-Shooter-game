#include "Match/UCTestBot.h"
#include "Character/UCActionComponent.h"
#include "Character/UCCharacter.h"
#include "Combat/UCThrown.h"
#include "Combat/UCWeaponComponent.h"
#include "Core/UCClasses.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Inventory/UCInventoryComponent.h"
#include "Match/UCMatch.h"

AUCTestBot::AUCTestBot() { bWantsPlayerState = true; PrimaryActorTick.bCanEverTick = true; }
void AUCTestBot::OnPossess(APawn* P)
{
	Super::OnPossess(P);
	if (UUCInventoryComponent* Inv = P->FindComponentByClass<UUCInventoryComponent>())
	{
		// A mix of weapons, so a test match covers every kind of shot.
		static constexpr int32 Kits[] = {10, 10, 11, 12, 13, 28, 39, 42}; const FUCItemDef* D = UCItems::Find(Kits[FMath::RandRange(0, UE_ARRAY_COUNT(Kits) - 1)]); if (!D) return;
		FUCSlot S; S.ItemId = D->Id; S.Count = 1; S.LoadedAmmo = D->Weapon.MagazineSize;
		Inv->AddItem(S); Inv->AddAmmo(D->Ammo, 300); Inv->ServerSelect(0);
	}
}
void AUCTestBot::Tick(float Dt)
{
	Super::Tick(Dt);
	const double T = GetWorld()->GetTimeSeconds();
	AUCMatchGameState* GS = GetWorld()->GetGameState<AUCMatchGameState>();
	AUCCharacter* Me = Cast<AUCCharacter>(GetPawn());
	if (!GS) return;
	if (!Me)
	{
		if (GS->GetState() != UCRules::EMatchState::Airship) return;
		if (LeaveAt < 0) LeaveAt = T + FMath::FRandRange(8.f, 38.f);
		if (T >= LeaveAt) if (AUCMatchGameMode* M = GetWorld()->GetAuthGameMode<AUCMatchGameMode>()) { LeaveAt = TNumericLimits<double>::Max(); M->LeaveAirship(this); }
		return;
	}
	if (T >= NextThink)
	{
		NextThink = T + FMath::FRandRange(0.7f, 1.3f);
		Enemy = nullptr; double Best = FMath::Square(7000.0);
		for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It)
		{
			const double D = FVector::DistSquared(It->GetActorLocation(), Me->GetActorLocation());
			if (*It == Me || It->Actions->IsDead() || D > Best || AUCPlayerState::AreTeammates(Me, *It)) continue;
			FCollisionQueryParams Q(SCENE_QUERY_STAT(UCBotSight), false, Me); Q.AddIgnoredActor(*It);
			if (!AUCThrown::IsSmoked(GetWorld(), Me->GetPawnViewLocation(), It->GetPawnViewLocation()) && !GetWorld()->LineTraceTestByChannel(Me->GetPawnViewLocation(), It->GetPawnViewLocation(), ECC_Visibility, Q)) { Best = D; Enemy = *It; }
		}
		const UCRules::FCircle C = GS->Storm.At(T);
		if (UCRules::InStorm({GS->Storm.To.X, GS->Storm.To.Y, GS->Storm.ToR}, Me->GetActorLocation().X, Me->GetActorLocation().Y)) Goal = FVector(GS->Storm.To.X, GS->Storm.To.Y, 0);
		else if (FVector::Dist2D(Goal, Me->GetActorLocation()) < 400.0 || UCRules::InStorm(C, Goal.X, Goal.Y)) Goal = Me->GetActorLocation() + FRotator(0, FMath::FRandRange(0.f, 360.f), 0).Vector() * 4000.f;
	}
	const APawn* E = Enemy.Get();
	const FVector Look = E ? E->GetActorLocation() : Goal + FVector(0, 0, Me->GetActorLocation().Z);
	SetFocalPoint(Look);
	Me->AddMovementInput((E ? Me->GetActorRightVector() * FMath::Sin(T + GetUniqueID()) : (Goal - Me->GetActorLocation())).GetSafeNormal2D());
	if (E && T >= NextShot)
	{
		NextShot = T + FMath::FRandRange(0.2f, 0.6f);
		UUCWeaponComponent* W = Me->FindComponentByClass<UUCWeaponComponent>();
		const UUCInventoryComponent* Inv = Me->FindComponentByClass<UUCInventoryComponent>();
		if (W && Inv && Inv->GetActiveSlot() && Inv->GetActiveSlot()->LoadedAmmo <= 0) W->ServerReload();
		else if (W) W->ServerFire(Me->GetPawnViewLocation(), FMath::VRandCone((E->GetActorLocation() - Me->GetPawnViewLocation()).GetSafeNormal(), 0.05f), T, ++Shots);
	}
}
