#include "Game/UCCheatManager.h"
#include "Building/UCBuilding.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Combat/UCHealthComponent.h"
#include "Components/CapsuleComponent.h"
#include "Core/UCDamageTypes.h"
#include "Core/UCDev.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Game/UCPlayerCharacter.h"
#include "HAL/IConsoleManager.h"
#include "Inventory/UCInventoryComponent.h"
#include "Inventory/UCPickup.h"
#include "Kismet/GameplayStatics.h"
#include "Match/UCMatch.h"
#include "Rules/DevCommands.h"
#include "World/UCShootingRange.h"
#include "World/UCSky.h"

void UUCCheatManager::Install()
{
#if !UE_BUILD_SHIPPING
	UCDev::Handler() = &UUCCheatManager::Run;
	for (const UCRules::FDevCommand& C : UCRules::DevCommands())
	{
		const FString Name = UTF8_TO_TCHAR(C.Name);
		if (IConsoleManager::Get().FindConsoleObject(*Name)) continue;
		IConsoleManager::Get().RegisterConsoleCommand(*Name, UTF8_TO_TCHAR(C.Help), FConsoleCommandWithWorldAndArgsDelegate::CreateLambda([Name](const TArray<FString>& Args, UWorld* World)
		{
			AUCPlayerController* PC = World ? Cast<AUCPlayerController>(World->GetFirstPlayerController()) : nullptr;
			if (PC && PC->IsLocalController()) PC->ServerDevCommand(Name + TEXT(" ") + FString::Join(Args, TEXT(" ")));
		}), ECVF_Cheat);
	}
#endif
}

FString UUCCheatManager::Run(AUCPlayerController& PC, const TArray<FString>& Words)
{
#if UE_BUILD_SHIPPING
	return FString();
#else
	std::vector<std::string> In;
	for (const FString& W : Words) In.emplace_back(TCHAR_TO_UTF8(*W.ToLower()));
	const UCRules::FDevCall Call = UCRules::ParseDevCommand(In);
	if (!Call.Command) return UTF8_TO_TCHAR(Call.Error.c_str());
	const std::vector<double>& A = Call.Args;
	UWorld* World = PC.GetWorld();
	AUCMatchGameMode* Mode = World->GetAuthGameMode<AUCMatchGameMode>();
	using E = UCRules::EDevCommand;
	// Commands for the whole match.
	switch (Call.Command->Id)
	{
	case E::SetZone: return Mode && Mode->DevSetStormPhase(static_cast<int32>(A[0])) ? TEXT("Storm phase set") : TEXT("No such phase, or no match running");
	case E::SkipPhase: return Mode && Mode->DevSkipPhase() ? TEXT("Skipped") : TEXT("Nothing to skip");
	case E::Weather:
		for (TActorIterator<AUCSkyManager> It(World); It; ++It) { It->Forced = A[0] < 0 ? static_cast<uint8>(UCRules::EWeather::Count) : static_cast<uint8>(A[0]); It->ForceNetUpdate(); return TEXT("Weather set"); }
		return TEXT("This map has no sky manager");
	case E::TimeScale: UGameplayStatics::SetGlobalTimeDilation(World, A[0]); return FString::Printf(TEXT("Speed x%.2f"), A[0]);
	default: break;
	}
	AUCPlayerCharacter* Me = Cast<AUCPlayerCharacter>(PC.GetPawn());
	if (!Me || !Me->Health->IsAlive()) return TEXT("You have no living character");
	switch (Call.Command->Id)
	{
	case E::God: Me->Health->bDevInvulnerable = !Me->Health->bDevInvulnerable; return Me->Health->bDevInvulnerable ? TEXT("Damage off") : TEXT("Damage on");
	case E::Heal: Me->Health->Restore(100.f, 100.f, false); Me->Health->Restore(100.f, 100.f, true); return TEXT("Healed");
	case E::GiveWeapon:
	{
		const FUCItemDef* D = UCItems::Find(static_cast<int32>(A[0]));
		if (!D || D->Type == EUCItemType::HarvestTool) return TEXT("No such item");
		FUCSlot S; S.ItemId = D->Id; S.Count = D->MaxStack; S.Rarity = static_cast<uint8>(A[1]); S.LoadedAmmo = D->Weapon.MagazineSize;
		return Me->Inventory->AddItem(S) < S.Count ? FString::Printf(TEXT("Gave %s"), *D->Name.ToString()) : FString(TEXT("Inventory full"));
	}
	case E::GiveAmmo: for (int32 i = 1; i < static_cast<int32>(EUCAmmo::Count); ++i) Me->Inventory->AddAmmo(static_cast<EUCAmmo>(i), static_cast<int32>(A[0])); return TEXT("Ammunition added");
	case E::GiveMats: for (uint8 i = 0; i < static_cast<uint8>(UCRules::EMaterial::Count); ++i) Me->Inventory->AddMaterial(i, static_cast<int32>(A[0])); return TEXT("Materials added");
	case E::Teleport: return Me->TeleportTo(FVector(A[0], A[1], A[2]), Me->GetActorRotation()) ? TEXT("Teleported") : TEXT("That spot is blocked");
	case E::SpawnLoot:
		for (int32 i = 0; i < static_cast<int32>(A[0]); ++i)
			World->SpawnActor<AUCLootContainer>(Me->GetActorLocation() + Me->GetActorForwardVector() * 250.f + Me->GetActorRightVector() * (i - (A[0] - 1) / 2) * 130.f - FVector(0, 0, Me->GetCapsuleComponent()->GetScaledCapsuleHalfHeight() - 40.f), Me->GetActorRotation());
		return TEXT("Loot placed");
	case E::KillMe:
		Me->Health->bDevInvulnerable = false;
		UGameplayStatics::ApplyDamage(Me, 100000.f, &PC, Me, UUCDamageType_BypassShield::StaticClass());
		return TEXT("Eliminated");
	case E::Ghost:
	{
		const bool bOn = !Me->GetUCMovement()->bCheatFlying;
		// Each side sets its own collision; it is not replicated.
		if (bOn) { Me->ClientCheatGhost(); Me->SetActorEnableCollision(false); Me->GetUCMovement()->bCheatFlying = true; Me->GetUCMovement()->SetMovementMode(MOVE_Flying); }
		else { Me->ClientCheatWalk(); Me->SetActorEnableCollision(true); Me->GetUCMovement()->bCheatFlying = false; Me->GetUCMovement()->SetMovementMode(MOVE_Falling); }
		return bOn ? TEXT("Ghost on") : TEXT("Ghost off");
	}
	case E::Crowd: if (!Mode) return TEXT("No match mode"); Mode->DevSpawnCrowd(static_cast<int32>(A[0]), Me->GetActorLocation()); return TEXT("Test bots added");
	case E::Range: return FString::Printf(TEXT("%d targets. uc.WeaponDebug 1 shows the weapon's spread and recoil"), AUCRangeTarget::Build(*World, FTransform(Me->GetViewRotation(), Me->GetActorLocation())));
	default: return TEXT("Not available");
	}
#endif
}
