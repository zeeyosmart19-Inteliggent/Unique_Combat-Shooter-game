#include "Building/UCHarvest.h"
#include "Core/UCLog.h"
#include "Net/UnrealNetwork.h"

UUCHarvestableComponent::UUCHarvestableComponent() { SetIsReplicatedByDefault(true); }
void UUCHarvestableComponent::GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const { Super::GetLifetimeReplicatedProps(Out); DOREPLIFETIME(UUCHarvestableComponent, Stage); }
void UUCHarvestableComponent::BeginPlay()
{
	Super::BeginPlay();
	const FUCHarvestRow* R = Row.GetRow<FUCHarvestRow>(TEXT("Harvestable"));
	if (!R) { UE_LOG(LogUCBuild, Warning, TEXT("%s has no harvest row"), *GetOwner()->GetName()); return; }
	Rules = R->ToRules(); State = UCRules::Fresh(Rules); bReady = true;
}
int32 UUCHarvestableComponent::ServerHit(float ToolDamage, int32 ToolTier, uint64 Seed, double HitAngleDeg, bool& bWeak, bool& bDestroyed)
{
	bWeak = bDestroyed = false;
	if (!bReady || !GetOwner()->HasAuthority()) return 0;
	const UCRules::FHarvestHit H = UCRules::ApplyHarvest(Rules, State, ToolDamage, ToolTier, Seed, HitAngleDeg);
	if (H.bRejected) return 0;
	bWeak = H.bWeak; bDestroyed = H.bDestroyed;
	if (Stage != H.NewStage) { Stage = H.NewStage; OnStageChanged.Broadcast(); }
	if (H.bDestroyed) GetOwner()->SetLifeSpan(2.f);   // the destruction effect plays from the stage change
	return H.Yield;
}
void UUCFoliageHarvestSubsystem::RegisterCell(int32 X, int32 Y, uint32 N) { Cells.FindOrAdd(CellKey(X, Y)) = UCRules::FFoliageCell(N); }
bool UUCFoliageHarvestSubsystem::ServerHit(uint64 Id, const UCRules::FHarvestRow& Row, float Damage, int32 Tier, uint64 Seed, double Angle, UCRules::FHarvestHit& Out)
{
	UCRules::FFoliageCell* C = Cells.Find(CellKey(UCRules::FoliageCellX(Id), UCRules::FoliageCellY(Id)));
	const uint32 I = UCRules::FoliageIndex(Id);
	if (!C || I >= C->Num() || C->IsRemoved(I)) return false;
	TMap<uint32, UCRules::FHarvestState>& L = Live.FindOrAdd(CellKey(UCRules::FoliageCellX(Id), UCRules::FoliageCellY(Id)));
	UCRules::FHarvestState* S = L.Find(I);
	if (!S) { S = &L.Add(I, UCRules::Fresh(Row)); S->Stage = C->StageOfInstance(I); }
	UCRules::FHarvestRow Mine = Row; Mine.Id = static_cast<int32>(Id ^ (Id >> 32));   // each instance has its own weak spots
	Out = UCRules::ApplyHarvest(Mine, *S, Damage, Tier, Seed, Angle);
	if (Out.bRejected) return false;
	if (Out.bDestroyed) { C->Remove(I); L.Remove(I); Buffer.Push(Id); } else C->SetStage(I, Out.NewStage);
	return true;
}
void UUCFoliageHarvestSubsystem::FlushRemovals()
{
	TArray<uint64> Batch; for (const uint64 Id : Buffer.Flush()) Batch.Add(Id);
	if (Batch.IsEmpty()) return;
	// The batch is ready for one reliable message to every client in relevancy; sending it is wired by the game state (not yet written, listed in Docs/phase09_15/README.md).
	UE_LOG(LogUCBuild, Verbose, TEXT("Foliage removals this tick: %d"), Batch.Num());
}
void UUCFoliageHarvestSubsystem::ApplyRemovals(const TArray<uint64>& Ids)
{
	for (const uint64 Id : Ids) if (UCRules::FFoliageCell* C = Cells.Find(CellKey(UCRules::FoliageCellX(Id), UCRules::FoliageCellY(Id)))) C->Remove(UCRules::FoliageIndex(Id));
}
TArray<uint8> UUCFoliageHarvestSubsystem::SnapshotCell(int32 X, int32 Y) const { const UCRules::FFoliageCell* C = Cells.Find(CellKey(X, Y)); TArray<uint8> Out; if (C) for (const uint8 B : C->Snapshot()) Out.Add(B); return Out; }
bool UUCFoliageHarvestSubsystem::RestoreCell(int32 X, int32 Y, const TArray<uint8>& Bytes)
{
	std::vector<uint8_t> V(Bytes.GetData(), Bytes.GetData() + Bytes.Num()); UCRules::FFoliageCell C;
	if (!UCRules::FFoliageCell::Restore(V, C)) return false;
	Cells.FindOrAdd(CellKey(X, Y)) = C; return true;
}
