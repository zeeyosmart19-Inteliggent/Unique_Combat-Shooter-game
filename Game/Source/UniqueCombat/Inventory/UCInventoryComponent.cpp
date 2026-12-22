#include "Inventory/UCInventoryComponent.h"
#include "Inventory/UCPickup.h"
#include "Rules/Building.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "Net/UnrealNetwork.h"

UUCInventoryComponent::UUCInventoryComponent()
{
	SetIsReplicatedByDefault(true);
	Slots.SetNum(UCRules::FInventoryRules::NumSlots);
	Ammo.Init(0, static_cast<int32>(EUCAmmo::Count));
	Materials.Init(0, static_cast<int32>(UCRules::EMaterial::Count));
}
void UUCInventoryComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const
{
	Super::GetLifetimeReplicatedProps(Out);
	DOREPLIFETIME_CONDITION(UUCInventoryComponent, ActiveSlot, COND_OwnerOnly);
	DOREPLIFETIME_CONDITION(UUCInventoryComponent, LastAckedSeq, COND_OwnerOnly);
	DOREPLIFETIME(UUCInventoryComponent, HeldItem);
	DOREPLIFETIME(UUCInventoryComponent, HeldRarity);
	DOREPLIFETIME_CONDITION(UUCInventoryComponent, Slots, COND_OwnerOnly);
	DOREPLIFETIME_CONDITION(UUCInventoryComponent, Ammo, COND_OwnerOnly);
	DOREPLIFETIME_CONDITION(UUCInventoryComponent, Materials, COND_OwnerOnly);
}
UCRules::FInventoryRules UUCInventoryComponent::ToRules() const
{
	UCRules::FInventoryRules R;
	for (int32 i = 0; i < R.NumSlots && i < Slots.Num(); ++i)
		R.Slots[i] = {Slots[i].ItemId, Slots[i].Count, static_cast<UCRules::ERarity>(Slots[i].Rarity), Slots[i].LoadedAmmo};
	return R;
}
void UUCInventoryComponent::FromRules(const UCRules::FInventoryRules& R)
{
	for (int32 i = 0; i < R.NumSlots; ++i)
	{
		FUCSlot& S = Slots[i];
		S.ItemId = R.Slots[i].ItemId; S.Count = R.Slots[i].Count; S.Rarity = static_cast<uint8>(R.Slots[i].Rarity); S.LoadedAmmo = R.Slots[i].LoadedAmmo;
	}
	UpdateHeld();
}
void UUCInventoryComponent::OnRep_Held() { OnHeldChanged.Broadcast(); }
void UUCInventoryComponent::UpdateHeld()
{
	const FUCItemDef* D = GetActiveItem(); const FUCSlot* S = GetActiveSlot();
	const int32 Item = D ? D->Id : 0; const uint8 Rarity = D && S ? S->Rarity : 0;
	if (Item == HeldItem && Rarity == HeldRarity) return;
	HeldItem = Item; HeldRarity = Rarity;
	OnHeldChanged.Broadcast();
}
int32 UUCInventoryComponent::AddItem(const FUCSlot& In)
{
	const FUCItemDef* D = UCItems::Find(In.ItemId);
	if (!D || !GetOwner()->HasAuthority()) return In.Count;
	if (D->Type == EUCItemType::Ammo) return AddAmmo(D->Ammo, In.Count);
	UCRules::FInventoryRules R = ToRules();
	const int32 Left = R.Add({In.ItemId, In.Count, static_cast<UCRules::ERarity>(In.Rarity), In.LoadedAmmo}, D->MaxStack);
	FromRules(R);
	return Left;
}
int32 UUCInventoryComponent::AddAmmo(EUCAmmo T, int32 N)
{
	if (!Ammo.IsValidIndex(static_cast<int32>(T)) || T == EUCAmmo::None) return N;
	int32& A = Ammo[static_cast<int32>(T)]; const int32 Was = A;
	A = FMath::Clamp(A + N, 0, UCRules::AmmoCap(static_cast<UCRules::EAmmo>(T)));
	return N - (A - Was);
}
void UUCInventoryComponent::AddMaterial(uint8 T, int32 N) { if (Materials.IsValidIndex(T)) Materials[T] = UCRules::AddMaterial(Materials[T], N); }
bool UUCInventoryComponent::SpendMaterial(uint8 T, int32 N)
{
	if (!Materials.IsValidIndex(T) || N < 0 || Materials[T] < N) return false;
	Materials[T] -= N; return true;
}
void UUCInventoryComponent::ConsumeOne(int32 Slot) { UCRules::FInventoryRules R = ToRules(); R.Remove(Slot, 1); FromRules(R); }
void UUCInventoryComponent::SetLoadedAmmo(int32 Slot, int32 N) { if (Slots.IsValidIndex(Slot)) Slots[Slot].LoadedAmmo = N; }
const FUCItemDef* UUCInventoryComponent::GetActiveItem() const
{
	if (ActiveSlot < 0) return UCItems::Find(UCItems::HarvestToolId);
	return Slots.IsValidIndex(ActiveSlot) ? UCItems::Find(Slots[ActiveSlot].ItemId) : nullptr;
}
void UUCInventoryComponent::ServerSelect_Implementation(int32 Slot)
{
	if (Slot < -1 || Slot >= Slots.Num() || Slot == ActiveSlot || !OpLimit.Take(GetWorld()->GetTimeSeconds())) return;
	ActiveSlot = Slot; OnActiveChanged.Broadcast(); UpdateHeld();
}
void UUCInventoryComponent::ServerSwap_Implementation(int32 A, int32 B)
{
	if (A < 0 || B < 0 || A >= Slots.Num() || B >= Slots.Num() || !OpLimit.Take(GetWorld()->GetTimeSeconds())) return;
	UCRules::FInventoryRules R = ToRules();
	if (R.Swap(A, B)) { FromRules(R); OnActiveChanged.Broadcast(); }
}
void UUCInventoryComponent::ServerDrop_Implementation(int32 Slot, int32 Count)
{
	if (Slot < 0 || Slot >= Slots.Num() || Count < 1 || !OpLimit.Take(GetWorld()->GetTimeSeconds())) return;
	UCRules::FInventoryRules R = ToRules();
	const UCRules::FItemStack Out = R.Remove(Slot, Count);
	if (Out.ItemId == 0) return;
	FromRules(R); OnActiveChanged.Broadcast();
	FUCSlot S; S.ItemId = Out.ItemId; S.Count = Out.Count; S.Rarity = static_cast<uint8>(Out.Rarity); S.LoadedAmmo = Out.LoadedAmmo;
	SpawnDrop(S, GetOwner()->GetActorForwardVector() * 120.f);
}
void UUCInventoryComponent::ServerInventoryOp_Implementation(uint32 Seq, uint8 Op, int32 A, int32 B, int32 Count)
{
	if (Op > static_cast<uint8>(UCRules::EInvOp::Use) || !GetWorld()) return;
	UCRules::FInventory I;   // the mirror the rules work on; slots map one to one
	for (int32 s = 0; s < 5 && s < Slots.Num(); ++s) I.Slots[s] = {Slots[s].ItemId, Slots[s].Count, static_cast<UCRules::ERarity>(FMath::Min<int32>(Slots[s].Rarity, 4)), Slots[s].LoadedAmmo};
	OpServer.Inv = I; OpServer.LastSeq = LastAckedSeq;
	OpServer.StackOf = [](int32 Id) { const FUCItemDef* D = UCItems::Find(Id); return D ? D->MaxStack : 1; };
	OpServer.Consumable = [](int32 Id) { const FUCItemDef* D = UCItems::Find(Id); return D && (D->Type == EUCItemType::Heal || D->Type == EUCItemType::Shield); };
	const int64 DroppedBefore = OpServer.Dropped;
	const UCRules::EInvResult R = OpServer.Handle({Seq, static_cast<UCRules::EInvOp>(Op), A, B, Count}, GetWorld()->GetTimeSeconds());
	LastAckedSeq = OpServer.LastSeq;   // the client replays anything newer on top of what it receives
	if (R != UCRules::EInvResult::Ok) return;
	FUCSlot Dropped;
	if (Op == static_cast<uint8>(UCRules::EInvOp::Drop) && Slots.IsValidIndex(A) && OpServer.Dropped > DroppedBefore) { Dropped = Slots[A]; Dropped.Count = static_cast<int32>(OpServer.Dropped - DroppedBefore); }
	for (int32 s = 0; s < 5 && s < Slots.Num(); ++s) { const UCRules::FItemStack& S = OpServer.Inv.Slots[s]; Slots[s].ItemId = S.ItemId; Slots[s].Count = S.Count; Slots[s].Rarity = static_cast<uint8>(S.Rarity); Slots[s].LoadedAmmo = S.LoadedAmmo; }
	if (Dropped.ItemId != 0) SpawnDrop(Dropped, GetOwner()->GetActorForwardVector() * 120.f);
	OnActiveChanged.Broadcast(); UpdateHeld();
}
void UUCInventoryComponent::SpawnDrop(const FUCSlot& S, const FVector& Offset)
{
	if (AUCPickup* P = GetWorld()->SpawnActor<AUCPickup>(GetOwner()->GetActorLocation() + Offset, FRotator::ZeroRotator)) P->SetStack(S);
}
void UUCInventoryComponent::DropAll()
{
	if (!GetOwner()->HasAuthority()) return;
	for (int32 i = 0; i < Slots.Num(); ++i)
	{
		if (Slots[i].ItemId != 0) SpawnDrop(Slots[i], FRotator(0, i * 72.f, 0).Vector() * 100.f);
		Slots[i] = FUCSlot();
	}
	for (int32 i = 1; i < Ammo.Num(); ++i) if (Ammo[i] > 0) { FUCSlot S; S.ItemId = UCItems::AmmoItem(static_cast<EUCAmmo>(i)); S.Count = Ammo[i]; Ammo[i] = 0; SpawnDrop(S, FRotator(0, 36.f + i * 72.f, 0).Vector() * 60.f); }
	UpdateHeld();
}
