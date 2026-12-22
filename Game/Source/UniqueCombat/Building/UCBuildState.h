// UNIQUE COMBAT - Phase 12. Authoritative build world and its compact replication.
// AUTHORITY ROLE: SERVER owns UCRules::BG::FWorld (Rules/BuildGrid.h, tested: placement, support, caps, 100k fuzz). Clients receive 12-byte pieces in a fast array; nothing is an actor per piece.
// STATUS: the older actor-per-piece UUCBuildComponent still works. Switching it to this state is the first item in Docs/phase09_15/README.md.
#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Info.h"
#include "Engine/NetSerialization.h"
#include "Subsystems/WorldSubsystem.h"
#include "Rules/BuildGrid.h"
#include "UCBuildState.generated.h"
USTRUCT()
struct FUCPackedPiece : public FFastArraySerializerItem
{
	GENERATED_BODY()
	UPROPERTY() int16 X = 0;
	UPROPERTY() int16 Y = 0;
	UPROPERTY() int16 Z = 0;
	UPROPERTY() uint8 Type = 0;
	UPROPERTY() uint8 RotTierHealth = 0;   // rot 2 bits, tier 2 bits, health bucket 4 bits
	UPROPERTY() uint16 Owner = 0;
};
USTRUCT()
struct FUCPieceArray : public FFastArraySerializer
{
	GENERATED_BODY()
	UPROPERTY() TArray<FUCPackedPiece> Items;
	bool NetDeltaSerialize(FNetDeltaSerializeInfo& P) { return FFastArraySerializer::FastArrayDeltaSerialize<FUCPackedPiece, FUCPieceArray>(Items, P, *this); }
};
template<> struct TStructOpsTypeTraits<FUCPieceArray> : public TStructOpsTypeTraitsBase2<FUCPieceArray> { enum { WithNetDeltaSerializer = true }; };
/** One per world. Dormant most of the time: it wakes for the frame a piece changes. Relevancy is by distance (Net/ relevancy table). */
UCLASS()
class UNIQUECOMBAT_API AUCBuildState : public AInfo
{
	GENERATED_BODY()
public:
	AUCBuildState();
	UPROPERTY(Replicated) FUCPieceArray Pieces;
	virtual void GetLifetimeReplicatedProps(TArray<FLifetimeProperty>& Out) const override;
	virtual bool IsNetRelevantFor(const AActor* RealViewer, const AActor* ViewTarget, const FVector& SrcLocation) const override { return true; }   // the array itself is small; per-piece relevancy is Phase 14 work
};
UCLASS()
class UNIQUECOMBAT_API UUCBuildAuthority : public UTickableWorldSubsystem
{
	GENERATED_BODY()
public:
	/** SERVER. Validates and places. Sequence ids make a repeated or old request harmless. Returns the rules' answer. */
	UCRules::BG::EPlace ServerPlace(int32 PlayerId, uint32 Seq, const UCRules::BG::FKey& Key, UCRules::BG::ETier Tier);
	/** SERVER. Damage from any source; destroyed pieces and everything that loses support are queued to fall, one every 0.1 s. */
	void ServerDamage(const UCRules::BG::FKey& Key, float Base, UCRules::BG::EHit Kind, float SpeedMs);
	virtual void Tick(float Dt) override;
	virtual TStatId GetStatId() const override { RETURN_QUICK_DECLARE_CYCLE_STAT(UUCBuildAuthority, STATGROUP_Tickables); }
	const UCRules::BG::FWorld& GetWorldRules() const { return Rules; }
	/** Bytes sent for pieces since start, for the bandwidth telemetry event. */
	int64 BytesQueued = 0;
	uint16 OwnerOf(int32 PlayerId) { return static_cast<uint16>(PlayerId & 0xFFFF); }
private:
	UCRules::BG::FWorld Rules; UCRules::BG::FCollapseQueue Collapse; TMap<int32, uint32> LastSeq; TMap<int32, UCRules::FTokenBucket> Limits;
	TMap<UCRules::BG::FKey, float> Health;
	TWeakObjectPtr<AUCBuildState> State;
	AUCBuildState* GetState();
	void Sync(const UCRules::BG::FKey& K, bool bRemove);
};
