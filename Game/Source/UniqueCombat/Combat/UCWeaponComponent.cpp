#include "Combat/UCWeaponComponent.h"
#include "Audio/UCFeedback.h"
#include "Building/UCBuilding.h"
#include "Camera/CameraComponent.h"
#include "Camera/UCCameraRig.h"
#include "Character/UCActionComponent.h"
#include "Character/UCCharacter.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Combat/UCHealthComponent.h"
#include "Combat/UCWeaponPresentation.h"
#include "Components/CapsuleComponent.h"
#include "Components/PrimitiveComponent.h"
#include "Core/UCClasses.h"
#include "Core/UCDamageTypes.h"
#include "Core/UCVec.h"
#include "Core/UCLog.h"
#include "Core/UCSettings.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/GameStateBase.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/PlayerState.h"
#include "HAL/IConsoleManager.h"
#include "Inventory/UCInventoryComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Net/UnrealNetwork.h"
#include "Vehicles/UCVehicle.h"
#include "World/UCInteractables.h"

/** Shots may come this much early: packets bunch up, and a client at 15 frames a second sends two at once. The average rate stays the same. */
static constexpr double ArrivalTolerance = 0.12;
#if !UE_BUILD_SHIPPING
static TAutoConsoleVariable<int32> CVarHitDebug(TEXT("uc.HitDebug"), 0, TEXT("1: draw the rewound hitboxes of every checked shot on a listen server or in standalone"));
#endif
static FVector Spread(const FVector& Dir, const UCRules::FSpreadOffset& O)
{
	const FMatrix M = FRotationMatrix(Dir.Rotation());   // the same axes on every machine
	return (Dir + M.GetUnitAxis(EAxis::Y) * FMath::Tan(FMath::DegreesToRadians(O.X)) + M.GetUnitAxis(EAxis::Z) * FMath::Tan(FMath::DegreesToRadians(O.Y))).GetSafeNormal();
}
/** See UCRules::PenetrationScale. */
static float Hardness(const FHitResult& H)
{
	if (const AUCBuildingPiece* P = Cast<AUCBuildingPiece>(H.GetActor())) return P->Material == 0 ? 1.f : P->Material == 1 ? 4.f : 6.f;
	if (H.GetActor() && H.GetActor()->IsA<AUCGlassField>()) return 0.05f;
	if (H.GetActor() && (H.GetActor()->IsA<AUCDoor>() || H.GetActor()->IsA<AUCBreakable>())) return 1.f;
	if (H.GetActor() && H.GetActor()->IsA<AUCVehicle>()) return 6.f;
	return 3.f;
}

UUCWeaponComponent::UUCWeaponComponent() { PrimaryComponentTick.bCanEverTick = true; SetIsReplicatedByDefault(true); }
void UUCWeaponComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME(UUCWeaponComponent, bReloading);
	DOREPLIFETIME(UUCWeaponComponent, Phase);
	DOREPLIFETIME_CONDITION(UUCWeaponComponent, FireSeed, COND_OwnerOnly);
	DOREPLIFETIME_CONDITION(UUCWeaponComponent, AckedShot, COND_OwnerOnly);
}
void UUCWeaponComponent::BeginPlay()
{
	Super::BeginPlay();
	Char = Cast<AUCCharacter>(GetOwner());
	Inv = GetOwner()->FindComponentByClass<UUCInventoryComponent>();
	Show = GetOwner()->FindComponentByClass<UUCWeaponPresentation>();
	if (!GetOwner()->HasAuthority()) return;
	FireSeed = FMath::Rand32();
	if (UUCHealthComponent* H = GetOwner()->FindComponentByClass<UUCHealthComponent>()) H->OnHurt.AddWeakLambda(this, [this]() { if (bDamageStopsReload && Server.ReloadEndTime >= 0.0) { UCRules::CancelReload(Server); bReloading = false; } });
	if (Inv) Inv->OnActiveChanged.AddUObject(this, &UUCWeaponComponent::ActiveChanged);
}
double UUCWeaponComponent::ServerClock() const { const AGameStateBase* GS = GetWorld()->GetGameState(); return GS ? GS->GetServerWorldTimeSeconds() : GetWorld()->GetTimeSeconds(); }
float UUCWeaponComponent::Rtt() const { const APlayerState* P = Char ? Char->GetPlayerState() : nullptr; return P && Char->GetController() && !Char->IsLocallyControlled() ? P->GetPingInMilliseconds() / 1000.f : 0.f; }
uint8 UUCWeaponComponent::Rarity() const { const FUCSlot* S = Inv ? Inv->GetActiveSlot() : nullptr; return S ? S->Rarity : 0; }
int32 UUCWeaponComponent::LoadedAmmo() const { const FUCSlot* S = Inv ? Inv->GetActiveSlot() : nullptr; return S ? S->LoadedAmmo : 0; }
int32 UUCWeaponComponent::GetShownAmmo() const { return FMath::Max(0, LoadedAmmo() - (Char && !Char->HasAuthority() ? static_cast<int32>(static_cast<uint16>(SentShot - AckedShot)) : 0)); }
bool UUCWeaponComponent::CanUse(const FUCItemDef& D) const
{
	const UUCHealthComponent* H = GetOwner()->FindComponentByClass<UUCHealthComponent>();
	if (!Char || !H || !H->IsAlive() || H->bUsingItem || Char->IsStunned()) return false;
	if (Char->GetRide()) return Char->GetSeat() != 0 && D.Type == EUCItemType::Weapon;   // passengers shoot, the driver drives
	const UUCCharacterMovementComponent* M = Char->GetUCMovement();
	if (M->IsInWater()) return D.bUnderwater;
	return !M->IsFreefalling() && !M->IsGliding() && !M->IsMantling() && !M->IsOnLadder();
}
UCRules::FAimContext UUCWeaponComponent::AimContext(float Ads) const
{
	UCRules::FAimContext C; C.Ads = Ads; if (!Char) return C;
	const UUCCharacterMovementComponent* M = Char->GetUCMovement(); const bool bRiding = Char->GetRide() != nullptr;
	C.Speed01 = bRiding ? FMath::Clamp(Char->GetRide()->GetVelocity().Size() / 1500.0, 0.0, 1.0) : FMath::Clamp((Char->GetVelocity().Size2D() - 40.0) / 360.0, 0.0, 1.0);
	C.bCrouched = Char->bIsCrouched && !M->IsSliding(); C.bAirborne = !bRiding && M->IsFalling(); C.bSprinting = M->IsSprinting() || M->IsSliding(); return C;
}
float UUCWeaponComponent::GetSpreadDeg() const { const FUCItemDef* D = Inv ? Inv->GetActiveItem() : nullptr; return D && D->Type == EUCItemType::Weapon && Char ? UCRules::CurrentSpread(D->Weapon, Char->HasAuthority() && !Char->IsLocallyControlled() ? Server : Local, AimContext(LocalAds), GetWorld()->GetTimeSeconds()) : 0.f; }
void UUCWeaponComponent::ActiveChanged()
{
	const FUCItemDef* D = Inv->GetActiveItem();
	UCRules::Equip(Server, D ? D->EquipSeconds : 0.25f, GetWorld()->GetTimeSeconds()); bReloading = false; ThrowHeldSince = -1.0; Melee.bStruck = true;
	if (UUCHealthComponent* H = GetOwner()->FindComponentByClass<UUCHealthComponent>()) H->CancelUse();
}
void UUCWeaponComponent::TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn)
{
	Super::TickComponent(Dt, Tick, Fn);
	if (!Char || !Inv) return;
	const double Now = GetWorld()->GetTimeSeconds(); const FUCItemDef* D = Inv->GetActiveItem();
	if (Char->HasAuthority()) TickServer(D, Now);
	if (bReloading && Char->GetLocalRole() != ROLE_SimulatedProxy) Char->StopSprint(EUCSprintStop::Reload, 0.1f);
	if (Char->IsLocallyControlled() && Char->IsPlayerControlled()) TickLocal(D, Now, Dt);
	// Both hands are needed in water and on ladders: the weapon goes on the back.
	const UUCCharacterMovementComponent* M = Char->GetUCMovement(); const bool bStow = M->IsInWater() || M->IsOnLadder() || M->IsFreefalling() || M->IsGliding() || (Char->GetRide() && Char->GetSeat() == 0);
	if (bStow != bStowed) { bStowed = bStow; Char->Actions->HandleCue(bStow ? EUCAnimCue::WeaponToBack : EUCAnimCue::WeaponToHand); }
}

// ---- Owning client
void UUCWeaponComponent::SetTrigger(bool bHeld)
{
	const FUCItemDef* D = Inv ? Inv->GetActiveItem() : nullptr; if (bHeld == bHeldTrigger || !D || !Char) { if (!bHeld) { bHeldTrigger = false; Trigger.Clear(); } return; }
	bHeldTrigger = bHeld; const double Now = GetWorld()->GetTimeSeconds();
	switch (D->Type)
	{
	case EUCItemType::Weapon:
		if (!bHeld) { Trigger.Release(D->Weapon); return; }
		if (!CanUse(*D)) return;
		if (GetShownAmmo() <= 0) { if (Now > NextDryClick) { NextDryClick = Now + 0.25; UCCue::Play(this, TEXT("Weapon_Empty"), Char->GetActorLocation(), FRotator::ZeroRotator, 0.6f, 1500.f); } Reload(); return; }
		Trigger.Press(D->Weapon); break;
	case EUCItemType::Heal: case EUCItemType::Shield: if (bHeld) if (UUCHealthComponent* H = GetOwner()->FindComponentByClass<UUCHealthComponent>()) H->ServerUseActiveItem(); break;
	case EUCItemType::Melee: case EUCItemType::HarvestTool: LocalHold = bHeld ? Now : LocalHold; if (!bHeld && D->Melee->ChargeSeconds > 0.f) SwingLocal(*D, Now); break;
	case EUCItemType::Throwable:
		if (bHeld && CanUse(*D)) { LocalHold = Now; ServerThrow(false, FVector::ZeroVector, FVector::ForwardVector, 0); }
		else if (!bHeld && LocalHold >= 0.0) ReleaseThrow(*D);
		break;
	default: break;
	}
	if (!bHeld) LocalHold = -1.0;
}
void UUCWeaponComponent::Reload()
{
	const FUCItemDef* D = Inv ? Inv->GetActiveItem() : nullptr; if (!D) return;
	if (D->Throw && D->Throw->Kind == UCRules::EThrow::Remote) { ServerDetonate(); return; }
	if (D->Type == EUCItemType::Weapon && !bReloading) ServerReload();
}
void UUCWeaponComponent::TickLocal(const FUCItemDef* D, double Now, float Dt)
{
	APlayerController* PC = Cast<APlayerController>(Char->GetController());
	// What the player did with the view since the last frame, without our own recoil.
	const float Pitch = PC ? FRotator::NormalizeAxis(PC->GetControlRotation().Pitch) : 0.f;
	const UCRules::FKick K = Recoil.Step(Dt, Pitch - LastPitch);
	if (PC) { FRotator R = PC->GetControlRotation(); R.Pitch = FMath::Clamp(Pitch + K.Up, -80.0, 80.0); R.Yaw += K.Side; PC->SetControlRotation(R); LastPitch = R.Pitch; }
	if (Inv->ActiveSlot != LocalSlot || (D ? D->Id : 0) != LocalItem)
	{
		LocalSlot = Inv->ActiveSlot; LocalItem = D ? D->Id : 0; Trigger.Clear(); LocalHold = -1.0; LocalMelee = UCRules::FMeleeState();
		UCRules::Equip(Local, D ? D->EquipSeconds : 0.25f, Now);
		const bool bGun = D && D->Type == EUCItemType::Weapon; Char->CameraRig->SetOptic(bGun ? D->Weapon.Zoom : 1.f, bGun ? D->Weapon.AdsSeconds : 0.2f, bGun && D->Weapon.bOverlay);
	}
	if (!D) return;
	LocalAds = FMath::FInterpConstantTo(LocalAds, Char->bIsAiming ? 1.f : 0.f, Dt, 1.f / FMath::Max(0.05f, D->Weapon.AdsSeconds));
	if (LocalHold >= 0.0 && D->Throw && D->Throw->bCook && Now - LocalHold >= D->Throw->Fuse) LocalHold = -1.0;   // the server lets go as well
	if (!CanUse(*D)) { Trigger.Clear(); LocalHold = -1.0; return; }
	if (D->Type == EUCItemType::Weapon)
	{
		Local.Ammo = GetShownAmmo(); Local.ReloadEndTime = bReloading && !(D->Weapon.bPerShell && Local.Ammo > 0) ? Now + 1.0 : -1.0;
		Trigger.Step(D->Weapon, Local, Now, Dt, [&](double At, const UCRules::FWeaponState& Before) { FireLocal(*D, At, Before); });
		if (GetShownAmmo() <= 0 && !bReloading && Inv->Ammo[static_cast<int32>(D->Ammo)] > 0 && UUCSettings::Get()->bAutoReload && Now > Local.NextFireTime && Now > NextDryClick) { NextDryClick = Now + 0.5; ServerReload(); }
	}
	else if (D->Melee && bHeldTrigger && D->Melee->ChargeSeconds <= 0.f) SwingLocal(*D, Now);
}
FVector UUCWeaponComponent::AimPoint(FVector& Eye) const
{
	const FVector Cam = Char->FollowCamera->GetComponentLocation(), View = Char->GetControlRotation().Vector(); Eye = Char->GetPawnViewLocation();
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCAim), false, Char); if (Char->GetRide()) Q.AddIgnoredActor(Char->GetRide());
	const FVector Start = Cam + View * FMath::Max(0.0, FVector::DotProduct(Eye - Cam, View));   // skip things between camera and character
	FHitResult H; const double Dist = GetWorld()->LineTraceSingleByChannel(H, Start, Cam + View * 70000.0, ECC_Visibility, Q) ? FVector::DotProduct(H.ImpactPoint - Cam, View) : 70000.0;
	return V3(UCRules::Converge(R3(Cam), R3(View), R3(Eye), Dist));
}
void UUCWeaponComponent::FireLocal(const FUCItemDef& D, double At, const UCRules::FWeaponState& Before)
{
	FVector Eye; const FVector Dir = AimPoint(Eye); const uint16 Shot = ++SentShot; const uint32 Seed = UCRules::MixSeed(FireSeed, Shot);
	const float Cone = UCRules::CurrentSpread(D.Weapon, Before, AimContext(LocalAds), At);   // the server does the same sum Char->StopSprint(EUCSprintStop::Fire, 0.25f);
	const UCRules::FKick K = UCRules::RecoilKick(D.Weapon, D.Id, Local.Streak, Seed, LocalAds, Char->bIsCrouched); Recoil.Kick(K); Char->CameraRig->AddRecoil(K.Up * 0.25f, K.Side * 0.25f);
	FUCWeaponEvent E; E.Type = static_cast<uint8>(EUCWeaponEvent::Fire); E.Item = D.Id; E.From = Eye; E.Dir = Dir; E.Seed = Seed; E.Spread = static_cast<uint16>(FMath::RoundToInt(Cone * 100.f));
	if (Show) Show->OnWeaponEvent(E, true);
	if (!Char->HasAuthority())
	{
		Char->Actions->NotifyShot();
		if (D.Weapon.ProjectileSpeed > 0.f) AUCThrown::Launch(*GetWorld(), *Char, MakeThrow(D, Eye, Spread(Dir, UCRules::SpreadOffset(Seed, 0, 1, Cone)), 0.f, Shot, ServerClock()), true);
	}
	ServerFire(Eye, Dir, ServerClock() - (GetWorld()->GetTimeSeconds() - At), Shot);
}
void UUCWeaponComponent::SwingLocal(const FUCItemDef& D, double Now)
{
	if (!CanUse(D) || Now < Local.EquipEnd) return;
	const float Held = LocalHold >= 0.0 ? static_cast<float>(Now - LocalHold) : 0.f;
	if (!LocalMelee.Begin(*D.Melee, Now, Held, 0.0)) return;
	FVector Eye; const FVector Dir = AimPoint(Eye); Char->StopSprint(EUCSprintStop::Fire, 0.2f);
	if (!Char->HasAuthority()) Char->Actions->Predict(EUCAction::Harvest, UCRules::SwingSeconds(*D.Melee), static_cast<uint8>(LocalMelee.Step));
	FUCWeaponEvent E; E.Type = static_cast<uint8>(EUCWeaponEvent::Swing); E.Item = D.Id; E.From = Eye; E.Dir = Dir; if (Show) Show->OnWeaponEvent(E, true);
	ServerSwing(Dir, ServerClock(), Held);
}
FUCThrowStart UUCWeaponComponent::MakeThrow(const FUCItemDef& D, const FVector& Eye, const FVector& Dir, float Fuse, uint16 Shot, double Time) const
{
	FUCThrowStart S; S.Item = D.Id; S.Fuse = Fuse; S.Shot = Shot; S.Rarity = Rarity(); S.Time = Time;
	// Thrown by hand a little above the aim line, from beside the head, never from behind a wall.
	const FVector Side = FRotationMatrix(Dir.Rotation()).GetUnitAxis(EAxis::Y); FVector At = Eye + Side * 20.0 + Dir * 45.0 - FVector(0, 0, 10); FHitResult H;
	if (GetWorld()->SweepSingleByChannel(H, Eye, At, FQuat::Identity, ECC_Visibility, FCollisionShape::MakeSphere(7.f), FCollisionQueryParams(SCENE_QUERY_STAT(UCThrowStart), false, Char))) At = H.Location;
	S.At = At; S.Velocity = D.Throw ? (Dir + FVector(0, 0, 0.18)).GetSafeNormal() * D.Throw->Speed + Char->GetVelocity() * 0.4 : Dir * D.Weapon.ProjectileSpeed; return S;
}
void UUCWeaponComponent::ReleaseThrow(const FUCItemDef& D)
{
	FVector Eye; const FVector Dir = AimPoint(Eye); const uint16 Shot = ++SentShot;
	if (!Char->HasAuthority()) { const float Fuse = UCRules::CookedFuse(*D.Throw, GetWorld()->GetTimeSeconds() - LocalHold); AUCThrown::Launch(*GetWorld(), *Char, MakeThrow(D, Eye, Dir, Fuse, Shot, ServerClock()), true); Char->Actions->Predict(EUCAction::ThrowRelease, 0.35f); }
	ServerThrow(true, Eye, Dir, Shot);
}
float UUCWeaponComponent::GetHoldProgress() const
{
	const FUCItemDef* D = Inv && LocalHold >= 0.0 ? Inv->GetActiveItem() : nullptr; if (!D) return 0.f;
	const double Held = GetWorld()->GetTimeSeconds() - LocalHold; return D->Throw && D->Throw->bCook ? FMath::Clamp(Held / D->Throw->Fuse, 0.0, 1.0) : D->Melee && D->Melee->ChargeSeconds > 0.f ? FMath::Clamp(Held / D->Melee->ChargeSeconds, 0.0, 1.0) : 0.f;
}
TArray<FVector> UUCWeaponComponent::GetThrowArc() const
{
	TArray<FVector> Out; const FUCItemDef* D = Inv && LocalHold >= 0.0 ? Inv->GetActiveItem() : nullptr; if (!D || !D->Throw || !Char) return Out;
	FVector Eye; const FVector Dir = AimPoint(Eye); const FUCThrowStart S = MakeThrow(*D, Eye, Dir, 0.f, 0, 0.0); FCollisionQueryParams Q(SCENE_QUERY_STAT(UCArc), false, Char);
	for (const UCRules::FVec3& P : UCRules::PreviewArc(D->Throw->Flight, R3(S.At), R3(S.Velocity), 2.5, [&](const UCRules::FVec3& A, const UCRules::FVec3& B) { return GetWorld()->LineTraceTestByChannel(V3(A), V3(B), ECC_Visibility, Q); })) Out.Add(V3(P));
	return Out;
}

// ---- Server
void UUCWeaponComponent::RecordBody(double Now)
{
	if (Now - History.LastTime() < 1.0 / 30.0 - 0.001) return;
	const FVector P = Char->GetActorLocation();
	History.Add(Now, UCRules::BodyFrame(R3(P), Char->GetActorRotation().Yaw, Char->GetCapsuleComponent()->GetScaledCapsuleHalfHeight(), Char->GetUCMovement()->IsSliding() || Char->GetUCMovement()->IsInWater()));
}
void UUCWeaponComponent::TickServer(const FUCItemDef* D, double Now)
{
	RecordBody(Now); StepSwing(Now);
	if (!D) return;
	ServerAds = FMath::FInterpConstantTo(ServerAds, Char->bIsAiming ? 1.f : 0.f, GetWorld()->GetDeltaSeconds(), 1.f / FMath::Max(0.05f, D->Weapon.AdsSeconds));
	if (Server.ReloadEndTime >= 0.0 && D->Type == EUCItemType::Weapon)
	{
		if (!CanUse(*D)) { UCRules::CancelReload(Server); Char->Actions->Interrupt(UCRules::EInterrupt::Fire); }
		Server.Ammo = LoadedAmmo(); int32 Reserve = Inv->Ammo[static_cast<int32>(D->Ammo)];
		if (const int32 Took = UCRules::FinishReload(D->Weapon, Server, Reserve, Now, Rarity())) { Inv->AddAmmo(D->Ammo, -Took); Inv->SetLoadedAmmo(Inv->ActiveSlot, Server.Ammo); }
	}
	bReloading = Server.ReloadEndTime >= 0.0;
	const uint8 P = static_cast<uint8>(D->Type == EUCItemType::Weapon ? UCRules::Phase(D->Weapon, Server, Now) : Now < Server.EquipEnd ? UCRules::EWeaponPhase::Equipping : UCRules::EWeaponPhase::Idle);
	if (P != Phase) { Phase = P; OnRep_Phase(); }
	// Cooked until the end: it goes off in the hand.
	if (ThrowHeldSince >= 0.0 && D->Throw && D->Throw->bCook && Now - ThrowHeldSince >= D->Throw->Fuse) { const FVector Eye = Char->GetPawnViewLocation(); ServerThrow_Implementation(true, Eye, Char->GetViewRotation().Vector(), AckedShot); }
}
void UUCWeaponComponent::OnRep_Phase() { if (Show && Char && GetNetMode() != NM_DedicatedServer) Show->OnPhase(static_cast<UCRules::EWeaponPhase>(Phase), LoadedAmmo()); }
void UUCWeaponComponent::ServerReload_Implementation()
{
	const FUCItemDef* D = Inv ? Inv->GetActiveItem() : nullptr; const double Now = GetWorld()->GetTimeSeconds();
	if (!D || D->Type != EUCItemType::Weapon || !ActionLimit.Take(Now) || !CanUse(*D)) return;
	Server.Ammo = LoadedAmmo(); const bool bTactical = Server.Ammo > 0;   // a round is still in the chamber: shorter
	if (!UCRules::StartReload(D->Weapon, Server, Inv->Ammo[static_cast<int32>(D->Ammo)], Now, Rarity())) return;
	bReloading = true;
	const float One = static_cast<float>(Server.ReloadEndTime - Now), All = D->Weapon.bPerShell ? One * FMath::Min(D->Weapon.MagazineSize - Server.Ammo, Inv->Ammo[static_cast<int32>(D->Ammo)]) : One;
	Char->Actions->Start(bTactical ? EUCAction::ReloadTactical : EUCAction::ReloadFull, All);
}
UUCWeaponComponent::FBodyTrace UUCWeaponComponent::TraceBodies(const FVector& From, const FVector& Dir, double Len, double View) const
{
	FBodyTrace Best; Best.Distance = Len;
	for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It)
	{
		AUCCharacter* C = *It; if (C == Char || (Char->GetRide() && C->GetRide() == Char->GetRide())) continue;
		const FVector To = C->GetActorLocation() - From; if (FVector::DotProduct(To, Dir) < -300.0 || (To - Dir * FVector::DotProduct(To, Dir)).SizeSquared() > FMath::Square(900.0)) continue;   // far from the line even after running for the whole rewind
		const UUCWeaponComponent* W = C->FindComponentByClass<UUCWeaponComponent>(); const UUCHealthComponent* H = C->FindComponentByClass<UUCHealthComponent>(); UCRules::FBodyFrame F;
		if (!W || !H || !H->IsAlive() || !W->History.Sample(View, F)) continue;
		const UCRules::FBodyHit Hit = UCRules::HitBody(F, R3(From), R3(Dir), Best.Distance);
#if !UE_BUILD_SHIPPING
		if (CVarHitDebug.GetValueOnGameThread() && Show) Show->DrawBody(F, Hit.Distance >= 0);
#endif
		if (Hit.Distance >= 0 && Hit.Distance < Best.Distance) { Best.Who = C; Best.Distance = Hit.Distance; Best.Zone = Hit.Zone; Best.At = From + Dir * Hit.Distance; }
	}
	return Best;
}
void UUCWeaponComponent::ServerFire_Implementation(FVector_NetQuantize10 Origin, FVector_NetQuantizeNormal Dir, double ClientTime, uint16 Shot)
{
	const double Now = GetWorld()->GetTimeSeconds(), Clock = ServerClock(); ++Odd.Shots;
	if (!FireLimit.Take(Now)) { ++Odd.Rate; return; }
	if (static_cast<int16>(Shot - AckedShot) <= 0) { ++Odd.Origin; return; }   // a repeated shot
	AckedShot = Shot;   // refused shots are answered too, so the client's counter comes right
	const FUCItemDef* D = Inv ? Inv->GetActiveItem() : nullptr; if (!D || !Char || D->Type != EUCItemType::Weapon || !CanUse(*D)) return;
	const FVector Eye = Char->GetPawnViewLocation(); double View = 0.0;
	if (!UCRules::IsShotPlausible(FVector::Dist(Origin, Eye), Dir.X, Dir.Y, Dir.Z)) { ++Odd.Origin; return; }
	if (UCRules::ViewTime(Clock, ClientTime, Rtt(), DrawDelay, View, MaxRewind) == UCRules::EShotTime::Rejected) { ++Odd.Time; return; }
	Server.Ammo = LoadedAmmo(); const float Cone = UCRules::CurrentSpread(D->Weapon, Server, AimContext(ServerAds), Now);
	const UCRules::EFireResult R = UCRules::TryFire(D->Weapon, Server, Now, ArrivalTolerance); if (R != UCRules::EFireResult::Fired) { if (R == UCRules::EFireResult::TooSoon) ++Odd.Rate; return; }
	Inv->SetLoadedAmmo(Inv->ActiveSlot, Server.Ammo); bReloading = false; Char->StopSprint(EUCSprintStop::Fire, 0.25f); Char->Actions->NotifyShot();
	if (Odd.IsOdd() && Odd.Shots % 100 == 0) UE_LOG(LogUCCombat, Warning, TEXT("Unusual shots: player %d, origin %d, time %d, rate %d, heads %d of %d hits"), Char->GetPlayerState() ? Char->GetPlayerState()->GetPlayerId() : -1, Odd.Origin, Odd.Time, Odd.Rate, Odd.Heads, Odd.Hits);

	const uint32 Seed = UCRules::MixSeed(FireSeed, Shot);
	FUCWeaponEvent E; E.Type = static_cast<uint8>(EUCWeaponEvent::Fire); E.Item = D->Id; E.From = Eye; E.Dir = Dir; E.Seed = Seed; E.Spread = static_cast<uint16>(FMath::RoundToInt(Cone * 100.f)); MulticastEvent(E);
	if (D->Weapon.ProjectileSpeed > 0.f) { AUCThrown::Launch(*GetWorld(), *Char, MakeThrow(*D, Eye, Spread(Dir, UCRules::SpreadOffset(Seed, 0, 1, Cone)), 0.f, Shot, Clock), false); return; }

	// Pellets on one body are added up and arrive as one hit.
	struct FSum { float Damage = 0.f; bool bHead = false; FVector At, Way; float Dist = 0.f; }; TMap<AUCCharacter*, FSum> Sums; const float Scale = UCRules::RarityDamage(Rarity());
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCShot), false, Char); if (Char->GetRide()) Q.AddIgnoredActor(Char->GetRide());
	for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It) Q.AddIgnoredActor(*It);   // bodies are tested where the shooter saw them
	for (int32 i = 0; i < D->Weapon.Pellets; ++i)
	{
		const FVector Way = Spread(Dir, UCRules::SpreadOffset(Seed, i, D->Weapon.Pellets, Cone)); FVector From = Eye; double Left = D->Weapon.Range; float Power = 1.f;
		for (int32 Walls = 0; Walls < 3 && Power > 0.f && Left > 1.0; ++Walls)
		{
			FHitResult H; const bool bWall = GetWorld()->LineTraceSingleByChannel(H, From, From + Way * Left, ECC_Visibility, Q);
			const FBodyTrace B = TraceBodies(From, Way, bWall ? H.Distance : Left, View);
			if (B.Who)
			{
				const float Dist = FVector::Dist(Eye, B.At); FSum& S = Sums.FindOrAdd(B.Who); const bool bHead = B.Zone == UCRules::EHitZone::Head;
				S.Damage += UCRules::DamageAtDistance(D->Weapon, Dist, bHead) * (B.Zone == UCRules::EHitZone::Limb ? D->Weapon.LimbMultiplier : 1.f) * Scale * Power; S.bHead |= bHead; S.At = B.At; S.Way = Way; S.Dist = Dist; break;
			}
			if (!bWall) break;
			if (AActor* A = H.GetActor()) UGameplayStatics::ApplyPointDamage(A, UCRules::DamageAtDistance(D->Weapon, FVector::Dist(Eye, H.ImpactPoint), false) * (A->ActorHasTag(TEXT("UCRange")) ? 1.f : D->Weapon.Structure) * Scale * Power,   // targets in the range count as players
				 Way, H, Char->GetController(), Char, UDamageType::StaticClass());
			// How thick is it? Look back from behind.
			const float Reach = D->Weapon.PenetrateCm; FHitResult Back; if (Reach <= 0.f || !H.GetComponent()) break;
			const FVector Behind = H.ImpactPoint + Way * (Reach + 2.0); if (!H.GetComponent()->LineTraceComponent(Back, Behind, H.ImpactPoint, Q) || Back.bStartPenetrating) break;
			Power *= UCRules::PenetrationScale(Reach, FVector::Dist(H.ImpactPoint, Back.ImpactPoint), Hardness(H)); Left -= FVector::Dist(From, Back.ImpactPoint); From = Back.ImpactPoint + Way * 0.5;
		}
	}
	for (const TPair<AUCCharacter*, FSum>& P : Sums)
	{
		FHitResult H(P.Key, P.Key->GetCapsuleComponent(), P.Value.At, -P.Value.Way);
		if (UUCHealthComponent* Hp = P.Key->FindComponentByClass<UUCHealthComponent>()) Hp->DescribeNextHit({P.Value.Way, P.Value.bHead, false, D->Id, P.Value.Dist});
		UGameplayStatics::ApplyPointDamage(P.Key, P.Value.Damage, P.Value.Way, H, Char->GetController(), Char, UDamageType::StaticClass());
		++Odd.Hits; Odd.Heads += P.Value.bHead; ReportHit(*P.Key, P.Value.bHead, P.Value.Damage);
	}
}
void UUCWeaponComponent::ReportHit(const AActor& Victim, bool bHead, float Damage)
{
	const APawn* V = Cast<APawn>(&Victim); if (!V || (Char && AUCPlayerState::AreTeammates(Char, V))) return;
	const UUCHealthComponent* H = V->FindComponentByClass<UUCHealthComponent>();
	ClientHitConfirm(bHead, H && H->bShieldJustBroke, H && !H->IsAlive(), static_cast<uint16>(FMath::Clamp(FMath::RoundToInt(Damage), 0, 999)));
}
void UUCWeaponComponent::ServerSwing_Implementation(FVector_NetQuantizeNormal Dir, double ClientTime, float ChargeHeld)
{
	const double Now = GetWorld()->GetTimeSeconds(); const FUCItemDef* D = Inv ? Inv->GetActiveItem() : nullptr; double View = 0.0;
	if (!D || !D->Melee || !Char || !CanUse(*D) || Now < Server.EquipEnd || !UCRules::IsShotPlausible(0.0, Dir.X, Dir.Y, Dir.Z)) return;
	if (UCRules::ViewTime(ServerClock(), ClientTime, Rtt(), DrawDelay, View, MaxRewind) == UCRules::EShotTime::Rejected) { ++Odd.Time; return; }
	if (!Melee.Begin(*D->Melee, Now, ChargeHeld)) { ++Odd.Rate; return; }
	SwingDir = Dir; SwingView = ServerClock() - View; bSwingWorld = false; Char->StopSprint(EUCSprintStop::Fire, 0.2f);
	Char->Actions->Start(EUCAction::Harvest, UCRules::SwingSeconds(*D->Melee), static_cast<uint8>(Melee.Step));
	FUCWeaponEvent E; E.Type = static_cast<uint8>(EUCWeaponEvent::Swing); E.Item = D->Id; E.From = Char->GetPawnViewLocation(); E.Dir = Dir; MulticastEvent(E);
}
void UUCWeaponComponent::StepSwing(double Now)
{
	const FUCItemDef* D = Inv->GetActiveItem(); if (!D || !D->Melee || Melee.bStruck || !CanUse(*D)) return;
	const UCRules::FMelee& M = *D->Melee; if (!Melee.InWindow(M, Now)) { if (Now > Melee.Start + M.Windup + M.Active + 0.05) Melee.bStruck = true; return; }
	const FVector Eye = Char->GetPawnViewLocation(); const double View = ServerClock() - SwingView, T01 = (Now - Melee.Start - M.Windup) / M.Active;
	// The look may turn during the swing, but not away from where it started by more than the arc.
	const FVector Look = FVector::DotProduct(SwingDir, Char->GetViewRotation().Vector()) > 0.5 ? Char->GetViewRotation().Vector() : SwingDir; const bool bTool = D->Type == EUCItemType::HarvestTool; const float Scale = UCRules::RarityDamage(Rarity());
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCSwing), false, Char); for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It) Q.AddIgnoredActor(*It);
	for (TActorIterator<AUCCharacter> It(GetWorld()); It; ++It)
	{
		AUCCharacter* C = *It; const UUCWeaponComponent* W = C != Char ? C->FindComponentByClass<UUCWeaponComponent>() : nullptr; UUCHealthComponent* H = C->FindComponentByClass<UUCHealthComponent>(); UCRules::FBodyFrame F;
		if (!W || !H || !H->IsAlive() || FVector::DistSquared(C->GetActorLocation(), Eye) > FMath::Square(M.Reach + 400.0) || !W->History.Sample(View, F)) continue;
		const FVector Chest = V3((F[1].A + F[1].B) * 0.5); if (UCRules::InReach(M, R3(Eye), R3(Look), R3(Chest), 34) < 0 || GetWorld()->LineTraceTestByChannel(Eye, Chest, ECC_Visibility, Q) || !Melee.Mark(C->GetUniqueID())) continue;
		const FVector Way = (Chest - Eye).GetSafeNormal(); const bool bHead = UCRules::HitBody(F, R3(Eye), R3(Look), M.Reach + 40).Zone == UCRules::EHitZone::Head && M.Head > 1.f, bBehind = FVector::DotProduct(C->GetActorForwardVector(), Way.GetSafeNormal2D()) > 0.6;
		const float Dmg = UCRules::MeleeDamage(M, Melee.Step, Melee.Charge, bHead, bBehind, Rarity());
		H->DescribeNextHit({Way, bHead, false, D->Id, static_cast<float>(FVector::Dist(Eye, Chest))}); FHitResult Hit(C, C->GetCapsuleComponent(), Chest, -Way);
		UGameplayStatics::ApplyPointDamage(C, Dmg, Way, Hit, Char->GetController(), Char, UDamageType::StaticClass()); ReportHit(*C, bHead, Dmg);
		if (!H->IsAlive() || AUCPlayerState::AreTeammates(Char, C)) continue;
		if (M.StunSeconds > 0.f) C->Stun(M.StunSeconds, 0.35f);
		if (M.Push > 0.f) C->LaunchCharacter(Way.GetSafeNormal2D() * M.Push * (0.5f + 0.5f * Melee.Charge) + FVector(0, 0, M.Push * 0.2f), false, false);
	}
	// One hit on the world per swing, when the edge passes the middle. The harvest tool uses the same swing.
	if (bSwingWorld || T01 < 0.5) return;
	bSwingWorld = true; FHitResult H;
	if (Melee.NumHits > 0 || !GetWorld()->SweepSingleByChannel(H, Eye, Eye + Look * M.Reach, FQuat::Identity, ECC_Visibility, FCollisionShape::MakeSphere(12.f), Q) || !H.GetActor()) return;
	UGameplayStatics::ApplyPointDamage(H.GetActor(), M.Damage * (1.f + M.ChargeBonus * Melee.Charge) * M.Structure * Scale, Look, H, Char->GetController(), Char, bTool ? TSubclassOf<UDamageType>(UUCDamageType_Harvest::StaticClass()) : TSubclassOf<UDamageType>(UDamageType::StaticClass()));
}
void UUCWeaponComponent::ServerThrow_Implementation(bool bRelease, FVector_NetQuantize10 Origin, FVector_NetQuantizeNormal Dir, uint16 Shot)
{
	const double Now = GetWorld()->GetTimeSeconds(); const FUCItemDef* D = Inv ? Inv->GetActiveItem() : nullptr; if (bRelease && static_cast<int16>(Shot - AckedShot) > 0) AckedShot = Shot;
	if (!D || !D->Throw || !Char || Now < Server.EquipEnd || !CanUse(*D)) { ThrowHeldSince = -1.0; return; }
	if (!bRelease) { if (ThrowHeldSince < 0.0 && ActionLimit.Take(Now)) { ThrowHeldSince = Now; Char->Actions->Start(EUCAction::ThrowWindup, 0.3f); } return; }
	if (ThrowHeldSince < 0.0) return;   // no windup, no throw
	const FVector Eye = Char->GetPawnViewLocation(); if (!UCRules::IsShotPlausible(FVector::Dist(Origin, Eye), Dir.X, Dir.Y, Dir.Z)) { ++Odd.Origin; ThrowHeldSince = -1.0; return; }
	const float Fuse = UCRules::CookedFuse(*D->Throw, Now - ThrowHeldSince); ThrowHeldSince = -1.0; Server.EquipEnd = Now + 0.5;   // next one out of the bag
	AUCThrown* T = AUCThrown::Launch(*GetWorld(), *Char, MakeThrow(*D, Eye, Dir, Fuse, Shot, ServerClock()), false); Char->Actions->Start(EUCAction::ThrowRelease, 0.35f);
	using UCRules::EThrow; const EThrow Kind = D->Throw->Kind;
	if (T && (Kind == EThrow::Mine || Kind == EThrow::Snare || Kind == EThrow::Remote))
	{
		// At most four lying around per player; the oldest goes.
		Placed.RemoveAll([](const TWeakObjectPtr<AUCThrown>& P) { return !P.IsValid() || P->GetStage() == EUCThrown::Burst; }); Placed.Add(T);
		if (Placed.Num() > 4) { if (AUCThrown* Old = Placed[0].Get()) Old->Destroy(); Placed.RemoveAt(0); }
	}
	FUCWeaponEvent E; E.Type = static_cast<uint8>(EUCWeaponEvent::Throw); E.Item = D->Id; E.From = Eye; E.Dir = Dir; MulticastEvent(E); Inv->ConsumeOne(Inv->ActiveSlot);
}
void UUCWeaponComponent::ServerDetonate_Implementation()
{
	const FUCItemDef* D = Inv ? Inv->GetActiveItem() : nullptr; if (!D || !D->Throw || D->Throw->Kind != UCRules::EThrow::Remote || !CanUse(*D) || !ActionLimit.Take(GetWorld()->GetTimeSeconds())) return;
	const TArray<TWeakObjectPtr<AUCThrown>> All = Placed; for (const TWeakObjectPtr<AUCThrown>& P : All) if (AUCThrown* T = P.Get()) T->Detonate();
}
void UUCWeaponComponent::MulticastEvent_Implementation(const FUCWeaponEvent& E)
{
	if (GetNetMode() == NM_DedicatedServer || !Show || !Char || (Char->IsLocallyControlled() && Char->IsPlayerControlled())) return;   // the owner saw it when it happened
	Show->OnWeaponEvent(E, false);
}
void UUCWeaponComponent::ClientHitConfirm_Implementation(bool bHead, bool bShield, bool bOut, uint16 Damage)
{
	LastHitTime = GetWorld()->GetTimeSeconds(); bLastHitHead = bHead; bLastHitShield = bShield; bLastHitElimination = bOut; LastHitDamage = Damage;
	if (Char) UCCue::Play(this, bOut ? TEXT("Hit_Elimination") : bShield ? TEXT("Hit_ShieldBreak") : bHead ? TEXT("Hit_Head") : TEXT("Hit_Body"), Char->GetPawnViewLocation());
}
