// UNIQUE COMBAT - Phase 14. Replication Graph with a 50 m spatial grid. Distances and rates come from Rules/NetPlan.h (tested without Unreal).
// AUTHORITY ROLE: SERVER only. STATUS: written, never compiled or run. The Replication Graph API is large; expect small signature fixes on first build.
// Iris was considered: Docs/net/replication_choice.md explains why the Replication Graph is used first and what would change that.
#pragma once
#include "CoreMinimal.h"
#include "ReplicationGraph.h"
#include "UCReplicationGraph.generated.h"
UCLASS(Transient, Config = Engine)
class UNIQUECOMBAT_API UUCReplicationGraph : public UReplicationGraph
{
	GENERATED_BODY()
public:
	virtual void ResetGameWorldState() override;
	virtual void InitGlobalActorClassSettings() override;
	virtual void InitGlobalGraphNodes() override;
	virtual void InitConnectionGraphNodes(UNetReplicationGraphConnection* Connection) override;
	virtual void RouteAddNetworkActorToNodes(const FNewReplicatedActorInfo& Info, FGlobalActorReplicationInfo& GlobalInfo) override;
	virtual void RouteRemoveNetworkActorToNodes(const FNewReplicatedActorInfo& Info) override;
private:
	UPROPERTY() TObjectPtr<UReplicationGraphNode_GridSpatialization2D> Grid;
	UPROPERTY() TObjectPtr<UReplicationGraphNode_ActorList> AlwaysRelevant;
	TArray<TObjectPtr<UReplicationGraphNode_AlwaysRelevant_ForConnection>> PerConnection;
	TClassMap<FClassReplicationInfo> Policies;
	void SetPolicy(UClass* Class, float CullDistanceCm, float Hz, bool bDormancy);
};
