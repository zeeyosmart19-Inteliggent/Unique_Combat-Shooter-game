#include "Net/UCReplicationGraph.h"
#include "Building/UCBuildState.h"
#include "Core/UCClasses.h"
#include "Game/UCPlayerCharacter.h"
#include "Inventory/UCPickup.h"
#include "Net/UCNetMetrics.h"
#include "Rules/NetPlan.h"

void UUCReplicationGraph::SetPolicy(UClass* Class, float CullDistanceCm, float Hz, bool bDormancy)
{
	FClassReplicationInfo Info; Info.SetCullDistanceSquared(CullDistanceCm * CullDistanceCm); Info.ReplicationPeriodFrame = FMath::Max(1, FMath::RoundToInt(NetDriver->NetServerMaxTickRate / FMath::Max(1.f, Hz)));
	GlobalActorReplicationInfoMap.SetClassInfo(Class, Info);
	(void)bDormancy;   // dormancy itself is requested on the actors (pickups, building state); the graph only honours it
}
void UUCReplicationGraph::InitGlobalActorClassSettings()
{
	Super::InitGlobalActorClassSettings();
	SetPolicy(AUCPlayerCharacter::StaticClass(), static_cast<float>(UCRules::RelevancyRadius(UCRules::ENetClass::Pawn)), 30.f, false);
	SetPolicy(AUCPickup::StaticClass(), static_cast<float>(UCRules::RelevancyRadius(UCRules::ENetClass::Loot)), 2.f, true);
	SetPolicy(AUCBuildState::StaticClass(), 0.f, 1.f, true);
}
void UUCReplicationGraph::InitGlobalGraphNodes()
{
	Grid = CreateNewNode<UReplicationGraphNode_GridSpatialization2D>(); Grid->CellSize = static_cast<float>(UCRules::FRelevancyGrid::CellCm); Grid->SpatialBias = FVector2D(-420000.0, -420000.0);
	AddGlobalGraphNode(Grid);
	AlwaysRelevant = CreateNewNode<UReplicationGraphNode_ActorList>(); AddGlobalGraphNode(AlwaysRelevant);
}
void UUCReplicationGraph::InitConnectionGraphNodes(UNetReplicationGraphConnection* Connection)
{
	Super::InitConnectionGraphNodes(Connection);
	UReplicationGraphNode_AlwaysRelevant_ForConnection* N = CreateNewNode<UReplicationGraphNode_AlwaysRelevant_ForConnection>(); PerConnection.Add(N); Connection->AddConnectionGraphNode(N, this);
}
void UUCReplicationGraph::RouteAddNetworkActorToNodes(const FNewReplicatedActorInfo& Info, FGlobalActorReplicationInfo& GlobalInfo)
{
	const AActor* A = Info.Actor;
	if (A->IsA<AGameStateBase>() || A->IsA<APlayerState>() || A->IsA<AUCBuildState>()) { AlwaysRelevant->NotifyAddNetworkActor(Info); return; }
	if (A->bAlwaysRelevant) { AlwaysRelevant->NotifyAddNetworkActor(Info); return; }
	if (A->GetNetDormancy() != DORM_Never) { GlobalInfo.bWantsToBeDormant = true; }
	Grid->AddActor_Static(Info, GlobalInfo);   // pawns move, but the grid re-bins dynamic actors itself via AddActor_Dynamic when they are registered as such
}
void UUCReplicationGraph::RouteRemoveNetworkActorToNodes(const FNewReplicatedActorInfo& Info) { AlwaysRelevant->NotifyRemoveNetworkActor(Info); Grid->RemoveActor_Static(Info); }
void UUCReplicationGraph::ResetGameWorldState() { Super::ResetGameWorldState(); PerConnection.Reset(); }
