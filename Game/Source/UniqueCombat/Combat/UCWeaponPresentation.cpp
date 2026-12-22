#include "Combat/UCWeaponPresentation.h"
#include "Audio/UCFeedback.h"
#include "Character/UCActionComponent.h"
#include "Character/UCCharacter.h"
#include "Combat/UCWeaponComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "DrawDebugHelpers.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "Inventory/UCInventoryComponent.h"
#include "Kismet/GameplayStatics.h"
#include "NiagaraComponent.h"
#include "NiagaraFunctionLibrary.h"

void UUCWeaponPresentation::BeginPlay()
{
	Super::BeginPlay(); Char = Cast<AUCCharacter>(GetOwner());
	if (GetNetMode() != NM_DedicatedServer) Looks = LoadObject<UUCWeaponLooks>(nullptr, TEXT("/Game/UC/Combat/DA_WeaponLooks.DA_WeaponLooks"), nullptr, LOAD_NoWarn | LOAD_Quiet);
}
const FUCWeaponLook* UUCWeaponPresentation::Look(const FUCItemDef& D) const
{
	if (!Looks) return nullptr;
	if (const FUCWeaponLook* L = Looks->Items.Find(D.Id)) return L;
	const int32 c = static_cast<int32>(D.Gun); return D.Type == EUCItemType::Weapon && Looks->Classes.IsValidIndex(c) ? &Looks->Classes[c] : nullptr;
}
FVector UUCWeaponPresentation::MuzzlePoint() const
{
	const USkeletalMeshComponent* M = Char->Actions->GetHeldMesh();
	if (M && M->GetSkeletalMeshAsset() && M->DoesSocketExist(TEXT("Muzzle"))) return M->GetSocketLocation(TEXT("Muzzle"));
	return Char->GetPawnViewLocation() + Char->GetActorRightVector() * 25.0 + Char->GetActorForwardVector() * 55.0 - FVector(0, 0, 18);
}
void UUCWeaponPresentation::OnWeaponEvent(const FUCWeaponEvent& E, bool bOwn)
{
	const FUCItemDef* D = UCItems::Find(E.Item); const APlayerController* PC = GetWorld()->GetFirstPlayerController();
	if (!D || !Char || GetNetMode() == NM_DedicatedServer || !PC) return;
	FVector Ear; FRotator View; PC->GetPlayerViewPoint(Ear, View); const double Far = FVector::Dist(Ear, E.From); const FUCWeaponLook* L = Look(*D); const FVector Muzzle = MuzzlePoint();
	if (E.Type == static_cast<uint8>(EUCWeaponEvent::Swing)) { if (L && L->Swing) UGameplayStatics::PlaySoundAtLocation(this, L->Swing, E.From); else UCCue::Play(this, TEXT("Melee_Swing"), E.From, FRotator::ZeroRotator, 0.8f, 4000.f); return; }
	if (E.Type == static_cast<uint8>(EUCWeaponEvent::Throw)) { UCCue::Play(this, TEXT("Throw_Release"), E.From, FRotator::ZeroRotator, 0.7f, 4000.f); return; }
	if (USoundBase* S = !L ? nullptr : Far > 6000.0 && L->FireFar ? L->FireFar.Get() : L->Fire.Get()) UGameplayStatics::PlaySoundAtLocation(this, S, Muzzle); else UCCue::Play(this, TEXT("Weapon_Fire"), Muzzle, FRotator::ZeroRotator, 1.f, 60000.f);
	if (Far > DrawDistance) return;
	// Effects come from Niagara's pool and give themselves back.
	const auto Spawn = [&](UNiagaraSystem* S, const FVector& At, const FRotator& R) { return S ? UNiagaraFunctionLibrary::SpawnSystemAtLocation(this, S, At, R, FVector::OneVector, true, true, ENCPoolMethod::AutoRelease) : nullptr; };
	if (L) { Spawn(L->Muzzle, Muzzle, E.Dir.Rotation()); if (Far < 2500.0) Spawn(L->Shell, Muzzle - E.Dir * 30.0, E.Dir.Rotation()); const UUCInventoryComponent* Inv = GetOwner()->FindComponentByClass<UUCInventoryComponent>(); if (Inv && Inv->HeldRarity >= 3) Spawn(L->RarityEffect, Muzzle, E.Dir.Rotation()); }
	if (D->Weapon.ProjectileSpeed > 0.f) return;   // it can be seen flying
	const FMatrix M = FRotationMatrix(E.Dir.Rotation()); FCollisionQueryParams Q(SCENE_QUERY_STAT(UCTracer), false, Char); const int32 Step = D->Weapon.Pellets > 6 ? 2 : 1;
	for (int32 i = 0; i < D->Weapon.Pellets; i += Step)
	{
		const UCRules::FSpreadOffset O = UCRules::SpreadOffset(E.Seed, i, D->Weapon.Pellets, E.Spread / 100.0);
		const FVector Way = (FVector(E.Dir) + M.GetUnitAxis(EAxis::Y) * FMath::Tan(FMath::DegreesToRadians(O.X)) + M.GetUnitAxis(EAxis::Z) * FMath::Tan(FMath::DegreesToRadians(O.Y))).GetSafeNormal();
		FHitResult H; const bool bHit = GetWorld()->LineTraceSingleByChannel(H, E.From, FVector(E.From) + Way * D->Weapon.Range, ECC_Visibility, Q); const FVector End = bHit ? H.ImpactPoint : FVector(E.From) + Way * FMath::Min<double>(D->Weapon.Range, 15000.0);
		if (L && L->Tracer) { if (UNiagaraComponent* T = Spawn(L->Tracer, Muzzle, Way.Rotation())) { T->SetVariablePosition(TEXT("Start"), Muzzle); T->SetVariablePosition(TEXT("End"), End); } }
#if ENABLE_DRAW_DEBUG
		else DrawDebugLine(GetWorld(), Muzzle, End, D->Id == 46 || D->Id == 36 ? FColor(120, 220, 255) : FColor(255, 220, 140), false, 0.05f, 0, bOwn ? 1.f : 1.5f);   // until the tracer effect exists
#endif
		if (!bHit) continue;
		if (L && L->Impact) Spawn(L->Impact, End, H.ImpactNormal.Rotation()); else UCCue::Play(this, H.GetActor() && H.GetActor()->IsA<APawn>() ? TEXT("Impact_Body") : TEXT("Impact_World"), End, H.ImpactNormal.Rotation(), 0.5f, 6000.f);
	}
}
void UUCWeaponPresentation::OnPhase(UCRules::EWeaponPhase Phase, int32)
{
	const UUCInventoryComponent* Inv = GetOwner()->FindComponentByClass<UUCInventoryComponent>(); const FUCItemDef* D = Inv ? UCItems::Find(Inv->HeldItem) : nullptr; if (!D || !Char) return;
	const FUCWeaponLook* L = Look(*D); const FVector At = Char->GetPawnViewLocation();
	const auto Play = [&](USoundBase* S, const TCHAR* Cue) { if (S) UGameplayStatics::PlaySoundAtLocation(this, S, At); else UCCue::Play(this, Cue, At, FRotator::ZeroRotator, 0.7f, 3500.f); };
	if (Phase == UCRules::EWeaponPhase::Reloading) Play(L ? L->Reload.Get() : nullptr, TEXT("Weapon_Reload"));
	else if (Phase == UCRules::EWeaponPhase::Equipping) Play(L ? L->Equip.Get() : nullptr, TEXT("Weapon_Equip"));
}
void UUCWeaponPresentation::DrawBody(const UCRules::FBodyFrame& F, bool bHit) const
{
#if ENABLE_DRAW_DEBUG
	for (const UCRules::FHitCapsule& C : F)
	{
		const FVector A(C.A.X, C.A.Y, C.A.Z), B(C.B.X, C.B.Y, C.B.Z);
		DrawDebugCapsule(GetWorld(), (A + B) / 2, FVector::Dist(A, B) / 2 + C.R, C.R, FRotationMatrix::MakeFromZ(A.Equals(B) ? FVector::UpVector : B - A).ToQuat(), bHit ? FColor::Red : FColor::Cyan, false, 2.f);
	}
#endif
}
