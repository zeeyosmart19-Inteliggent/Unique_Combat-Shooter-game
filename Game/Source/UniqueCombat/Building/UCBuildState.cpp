#include "Building/UCBuildState.h"
#include "Core/UCLog.h"
#include "Engine/World.h"
#include "Net/UnrealNetwork.h"
#include "Rules/Net.h"

AUCBuildState::AUCBuildState() { bReplicates = true; bAlwaysRelevant = true; SetNetDormancy(DORM_DormantAll); NetUpdateFrequency = 1.f; }
void AUCBuildState::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(AUCBuildState, Pieces); }
AUCBuildState* UUCBuildAuthority::GetState() { if (!State.IsValid() && GetWorld()->GetAuthGameMode()) State = GetWorld()->SpawnActor<AUCBuildState>(); return State.Get(); }
void UUCBuildAuthority::Sync(const UCRules::BG::FKey& K, bool bRemove)
{
	AUCBuildState* S = GetState(); if (!S) return;
	const auto It = Rules.Pieces.find(K);
	for (int32 i = 0; i < S->Pieces.Items.Num(); ++i)
		if (S->Pieces.Items[i].X == K.X && S->Pieces.Items[i].Y == K.Y && S->Pieces.Items[i].Z == K.Z && S->Pieces.Items[i].Type == static_cast<uint8>(K.Type) && (S->Pieces.Items[i].RotTierHealth & 3) == K.Rot)
		{
			if (bRemove || It == Rules.Pieces.end()) { S->Pieces.Items.RemoveAtSwap(i); S->Pieces.MarkArrayDirty(); } else { S->Pieces.Items[i].RotTierHealth = static_cast<uint8>((K.Rot & 3) | (static_cast<uint8>(It->second.Tier) << 2) | (It->second.HealthBucket << 4)); S->Pieces.MarkItemDirty(S->Pieces.Items[i]); }
			S->FlushNetDormancy(); BytesQueued += 12; return;
		}
	if (bRemove || It == Rules.Pieces.end()) return;
	FUCPackedPiece P; P.X = K.X; P.Y = K.Y; P.Z = K.Z; P.Type = static_cast<uint8>(K.Type); P.RotTierHealth = static_cast<uint8>((K.Rot & 3) | (static_cast<uint8>(It->second.Tier) << 2) | (It->second.HealthBucket << 4)); P.Owner = It->second.Owner;
	S->Pieces.Items.Add(P); S->Pieces.MarkItemDirty(S->Pieces.Items.Last()); S->FlushNetDormancy(); BytesQueued += 12;
}
UCRules::BG::EPlace UUCBuildAuthority::ServerPlace(int32 PlayerId, uint32 Seq, const UCRules::BG::FKey& Key, UCRules::BG::ETier Tier)
{
	uint32& Last = LastSeq.FindOrAdd(PlayerId);
	if (Seq <= Last) return UCRules::BG::EPlace::Stale;
	Last = Seq;
	if (!Limits.FindOrAdd(PlayerId, UCRules::FTokenBucket(12, 6)).Take(GetWorld()->GetTimeSeconds())) return UCRules::BG::EPlace::RateLimited;
	std::vector<UCRules::BG::FKey> Evicted;
	const UCRules::BG::EPlace R = Rules.Place(Key, OwnerOf(PlayerId), Tier, GetWorld()->GetTimeSeconds(), &Evicted);
	if (R != UCRules::BG::EPlace::Ok) return R;
	for (const UCRules::BG::FKey& E : Evicted) { Health.Remove(E); Sync(E, true); }
	const UCRules::BG::FKey C = UCRules::BG::Canon(Key); Health.Add(C, UCRules::BG::PieceMaxHp(Tier)); Sync(C, false);
	return R;
}
void UUCBuildAuthority::ServerDamage(const UCRules::BG::FKey& Key, float Base, UCRules::BG::EHit Kind, float SpeedMs)
{
	const UCRules::BG::FKey C = UCRules::BG::Canon(Key); const auto It = Rules.Pieces.find(C); float* Hp = Health.Find(C);
	if (It == Rules.Pieces.end() || !Hp) return;
	*Hp -= UCRules::BG::StructureDamage(Base, Kind, SpeedMs, It->second.Tier);
	It->second.HealthBucket = UCRules::BG::HealthBucket(*Hp, UCRules::BG::PieceMaxHp(It->second.Tier));
	if (*Hp > 0.f) { Sync(C, false); return; }
	std::vector<UCRules::BG::FKey> Fallen = Rules.Destroy(C);   // C itself leaves now; the rest falls in order
	Sync(C, true); Health.Remove(C);
	if (Fallen.size() > 1) { Fallen.erase(Fallen.begin()); Collapse.Start(Fallen, C.X, C.Y, GetWorld()->GetTimeSeconds()); }
}
void UUCBuildAuthority::Tick(float)
{
	for (const UCRules::BG::FKey& K : Collapse.Pop(GetWorld()->GetTimeSeconds())) { Health.Remove(K); Sync(K, true); }
}
