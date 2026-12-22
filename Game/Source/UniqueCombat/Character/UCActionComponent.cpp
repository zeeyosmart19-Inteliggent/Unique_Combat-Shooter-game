#include "Character/UCActionComponent.h"
#include "Animation/AnimInstance.h"
#include "Animation/AnimMontage.h"
#include "Character/UCAnimationSet.h"
#include "Character/UCBodySubsystem.h"
#include "Character/UCCharacter.h"
#include "Character/UCCharacterMovementComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/AssetManager.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/World.h"
#include "Net/UnrealNetwork.h"
static_assert(static_cast<int>(EUCAction::Count) == static_cast<int>(UCRules::EAction::Count) && static_cast<int>(EUCAction::HitReact) == static_cast<int>(UCRules::EAction::HitReact), "Action lists differ");
static UCRules::EAction ToRules(EUCAction A) { return static_cast<UCRules::EAction>(A); }

UAnimMontage* UUCAnimationSet::Find(EUCWeaponClass Weapon, EUCAction Action, int32 Index) const
{
	const FUCWeaponAnims* W = Weapons.Find(Weapon);
	const FUCMontageList* L = W ? W->Actions.Find(Action) : nullptr;
	if (!L || L->Clips.IsEmpty()) L = Shared.Find(Action);
	return L && !L->Clips.IsEmpty() ? L->Clips[Index % L->Clips.Num()].Get() : nullptr;
}
void UUCAnimNotify_Cue::Notify(USkeletalMeshComponent* Mesh, UAnimSequenceBase* Animation, const FAnimNotifyEventReference& Ref)
{
	Super::Notify(Mesh, Animation, Ref);
	if (UUCActionComponent* A = Mesh && Mesh->GetOwner() ? Mesh->GetOwner()->FindComponentByClass<UUCActionComponent>() : nullptr) A->HandleCue(Cue);
}
FString UUCAnimNotify_Cue::GetNotifyName_Implementation() const { return StaticEnum<EUCAnimCue>()->GetNameStringByValue(static_cast<int64>(Cue)); }

UUCActionComponent::UUCActionComponent() { PrimaryComponentTick.bCanEverTick = true; SetIsReplicatedByDefault(true); }
void UUCActionComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME(UUCActionComponent, State);
	DOREPLIFETIME_CONDITION(UUCActionComponent, Shots, COND_SkipOwner);
	DOREPLIFETIME(UUCActionComponent, Hit);
	DOREPLIFETIME(UUCActionComponent, Death);
}
void UUCActionComponent::BeginPlay() { Super::BeginPlay(); Char = Cast<ACharacter>(GetOwner()); if (Death.bDead) OnRep_Death(); }
EUCAction UUCActionComponent::GetAction() const { return Current != EUCAction::None && GetWorld()->GetTimeSeconds() < CurrentEnds ? Current : EUCAction::None; }

bool UUCActionComponent::Start(EUCAction Action, float Seconds, uint8 Index)
{
	if (!GetOwner()->HasAuthority() || Death.bDead || !UCRules::CanStartAction(ToRules(GetAction()), ToRules(Action))) return false;
	State.Action = static_cast<uint8>(Action); State.Index = Index; ++State.Count;
	State.Ticks = static_cast<uint8>(FMath::Clamp(FMath::RoundToInt(Seconds * 20.f), 0, 255));
	OnRep_State();   // the server needs the state too, and a listen server shows it
	return true;
}
void UUCActionComponent::Predict(EUCAction Action, float Seconds, uint8 Index)
{
	if (GetOwner()->HasAuthority() || Death.bDead || !UCRules::CanStartAction(ToRules(GetAction()), ToRules(Action))) return;
	Predicted = Action; PredictedUntil = GetWorld()->GetTimeSeconds() + 0.5;
	Show(Action, Seconds, Index);
}
void UUCActionComponent::OnRep_State()
{
	if (!HasBegunPlay()) return;
	const EUCAction Action = static_cast<EUCAction>(FMath::Min<uint8>(State.Action, static_cast<uint8>(EUCAction::Count) - 1));
	const bool bMine = Action == Predicted && GetWorld()->GetTimeSeconds() < PredictedUntil;
	Predicted = EUCAction::None;
	if (bMine) return;
	if (Action == EUCAction::None) Hide(); else Show(Action, State.Ticks / 20.f, State.Index);
}
void UUCActionComponent::Show(EUCAction Action, float Seconds, uint8 Index)
{
	UAnimMontage* Clip = Set ? Set->Find(WeaponClass, Action, Index) : nullptr;
	Current = Action;
	CurrentEnds = GetWorld()->GetTimeSeconds() + (Seconds > 0.f ? Seconds : Clip ? Clip->GetPlayLength() : 0.5f);
	PlayClip(Clip, Seconds);
}
void UUCActionComponent::PlayClip(UAnimMontage* Clip, float Seconds)
{
	UAnimInstance* Anim = Clip && Char && Char->GetMesh() && GetNetMode() != NM_DedicatedServer ? Char->GetMesh()->GetAnimInstance() : nullptr;
	if (!Anim) return;
	Anim->Montage_Play(Clip, UCRules::FitRate(Clip->GetPlayLength(), Seconds));
	Playing = Clip;
}
void UUCActionComponent::Hide()
{
	const float Blend = UCRules::ActionRule(ToRules(Current)).BlendOut;
	Current = EUCAction::None; CurrentEnds = 0.0;
	if (UAnimInstance* Anim = Playing && Char && Char->GetMesh() ? Char->GetMesh()->GetAnimInstance() : nullptr) Anim->Montage_Stop(Blend, Playing);
	Playing = nullptr;
	AttachHeld(true);   // an equip or a throw may have been cut half-way
}
void UUCActionComponent::Interrupt(UCRules::EInterrupt Why)
{
	if (!UCRules::StopsAction(ToRules(GetAction()), Why)) return;
	if (GetOwner()->HasAuthority()) { State.Action = 0; State.Ticks = 0; ++State.Count; }
	Hide();
}
void UUCActionComponent::NotifyShot()
{
	Interrupt(UCRules::EInterrupt::Fire);
	if (GetOwner()->HasAuthority()) ++Shots;
	OnRep_Shots();
}
void UUCActionComponent::OnRep_Shots()
{
	if (!HasBegunPlay() || !Set || !Char) return;
	const FUCWeaponAnims* W = Set->Weapons.Find(WeaponClass);
	const AUCCharacter* C = Cast<AUCCharacter>(Char);
	if (!W) return;
	UAnimMontage* Clip = C && C->bIsAiming && W->FireAds ? W->FireAds : W->FireHip;
	UAnimInstance* Anim = Clip && Char->GetMesh() && GetNetMode() != NM_DedicatedServer ? Char->GetMesh()->GetAnimInstance() : nullptr;
	if (Anim) Anim->Montage_Play(Clip);   // its own slot; does not touch the running action
}
void UUCActionComponent::NotifyHit(const UCRules::FHitCue& Cue)
{
	Interrupt(UCRules::EInterrupt::Damage);
	Hit.Cue = UCRules::PackHit(Cue); ++Hit.Count;
	OnRep_Hit();
}
void UUCActionComponent::OnRep_Hit()
{
	if (!HasBegunPlay() || !Set || Death.bDead) return;
	const UCRules::FHitCue H = UCRules::UnpackHit(Hit.Cue);
	const int32 i = H.bHead ? 4 : static_cast<int32>(H.Side);
	UAnimInstance* Anim = Char && Char->GetMesh() && GetNetMode() != NM_DedicatedServer ? Char->GetMesh()->GetAnimInstance() : nullptr;
	if (Anim && Set->HitReacts.IsValidIndex(i) && Set->HitReacts[i]) Anim->Montage_Play(Set->HitReacts[i], 1.f, EMontagePlayReturnType::MontageLength, 0.f, false);   // additive: stops nothing
}
void UUCActionComponent::Die(UCRules::EDeathPose Pose, const FVector& Direction, float Impulse)
{
	if (!GetOwner()->HasAuthority() || Death.bDead) return;
	Death.bDead = true; Death.Pose = static_cast<uint8>(Pose); Death.Direction = Direction.GetSafeNormal(); Death.Impulse = static_cast<uint16>(FMath::Clamp(Impulse, 0.f, 65535.f));
	OnRep_Death();
}
void UUCActionComponent::OnRep_Death()
{
	if (!Death.bDead || bDeathShown || !Char) return;   // Char is set in BeginPlay, which calls this again
	bDeathShown = true;
	Interrupt(UCRules::EInterrupt::Death);
	Char->GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision);   // bodies never block shots, doors or building
	Char->GetCharacterMovement()->StopMovementImmediately();
	Char->GetCharacterMovement()->DisableMovement();
	Char->GetCharacterMovement()->SetComponentTickEnabled(false);
	OnDied.Broadcast();
	if (GetNetMode() == NM_DedicatedServer) return;
	if (Held) { Held->DestroyComponent(); Held = nullptr; }
	UAnimMontage* Clip = Set && Set->Deaths.IsValidIndex(Death.Pose) ? Set->Deaths[Death.Pose].Get() : nullptr;
	const bool bNow = !Clip || UCRules::StartsAsRagdoll(static_cast<UCRules::EDeathPose>(Death.Pose));
	if (!bNow) PlayClip(Clip, 0.f);
	if (UUCBodySubsystem* Bodies = GetWorld()->GetSubsystem<UUCBodySubsystem>()) Bodies->Add(Char, Death.Direction * Death.Impulse, bNow ? 0.f : Clip->GetPlayLength() * 0.6f);
}
void UUCActionComponent::ServerEmote_Implementation(uint8 Index)
{
	if (Index >= 8 || !EmoteLimit.Take(GetWorld()->GetTimeSeconds())) return;   // the wheel has at most 8 slots
	if (GetAction() == EUCAction::None && Char && Char->GetCharacterMovement()->IsMovingOnGround() && Char->GetVelocity().SizeSquared2D() < 100.f) Start(EUCAction::Emote, 0.f, Index);
}
void UUCActionComponent::TickComponent(float Dt, ELevelTick Tick, FActorComponentTickFunction* Fn)
{
	Super::TickComponent(Dt, Tick, Fn);
	if (GetAction() == EUCAction::None || GetOwnerRole() == ROLE_SimulatedProxy) return;   // other players follow the server's decision
	const AUCCharacter* C = Cast<AUCCharacter>(Char);
	if (!C) return;
	if (C->GetUCMovement()->IsSprinting()) Interrupt(UCRules::EInterrupt::Sprint);
	if (C->GetVelocity().SizeSquared2D() > 400.f || C->GetUCMovement()->IsFalling()) Interrupt(UCRules::EInterrupt::Move);
}

void UUCActionComponent::SetHeld(int32 ItemId, EUCWeaponClass Class, float EquipSeconds)
{
	if (ItemId == HeldId || Death.bDead) return;
	const bool bFirst = HeldId == INDEX_NONE;
	HeldId = ItemId;
	Interrupt(UCRules::EInterrupt::WeaponSwitch);
	const EUCWeaponClass Old = WeaponClass; WeaponClass = Class;
	if (GetOwner()->HasAuthority() && !bFirst) Start(EUCAction::Equip, EquipSeconds);   // the delay that blocks shots is in UUCWeaponComponent, from the same number
	if (GetNetMode() == NM_DedicatedServer || !Set || !Char || !Char->GetMesh()) return;
	if (Old != Class || bFirst)
	{
		const FUCWeaponAnims* A = Set->Weapons.Find(Old); const FUCWeaponAnims* B = Set->Weapons.Find(Class);
		if (A && A->Layers && !bFirst) Char->GetMesh()->UnlinkAnimClassLayers(A->Layers);
		if (B && B->Layers) Char->GetMesh()->LinkAnimClassLayers(B->Layers);
	}
	if (!Held)
	{
		Held = NewObject<USkeletalMeshComponent>(GetOwner(), TEXT("HeldItem"));
		Held->SetupAttachment(Char->GetMesh(), TEXT("hand_r_weapon"));
		Held->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		Held->RegisterComponent();
	}
	AttachHeld(true);
	const TSoftObjectPtr<USkeletalMesh>* Mesh = Set->HeldMeshes.Find(ItemId);
	Held->SetSkeletalMesh(nullptr);
	if (!Mesh || Mesh->IsNull()) return;
	TWeakObjectPtr<UUCActionComponent> Weak(this); const TSoftObjectPtr<USkeletalMesh> Soft = *Mesh;
	UAssetManager::GetStreamableManager().RequestAsyncLoad(Soft.ToSoftObjectPath(), FStreamableDelegate::CreateLambda([Weak, Soft, ItemId]() { if (Weak.IsValid() && Weak->Held && Weak->HeldId == ItemId) Weak->Held->SetSkeletalMesh(Soft.Get()); }));
}
void UUCActionComponent::AttachHeld(bool bInHand)
{
	if (!Held || !Char) return;
	const FUCWeaponAnims* W = Set ? Set->Weapons.Find(WeaponClass) : nullptr;
	const FName Hand = WeaponClass == EUCWeaponClass::Pickaxe ? FName(TEXT("harvest_tool")) : FName(TEXT("hand_r_weapon"));
	Held->AttachToComponent(Char->GetMesh(), FAttachmentTransformRules::SnapToTargetNotIncludingScale, bInHand || !W ? Hand : W->HolsterSocket);
}
void UUCActionComponent::HandleCue(EUCAnimCue Cue)
{
	if (Cue == EUCAnimCue::WeaponToHand) AttachHeld(true);
	else if (Cue == EUCAnimCue::WeaponToBack) AttachHeld(false);
	else if (Held && (Cue == EUCAnimCue::PropAttach || Cue == EUCAnimCue::PropDetach || Cue == EUCAnimCue::ThrowRelease)) Held->SetVisibility(Cue == EUCAnimCue::PropAttach);
	OnCue.Broadcast(Cue);   // sounds and effects
}
