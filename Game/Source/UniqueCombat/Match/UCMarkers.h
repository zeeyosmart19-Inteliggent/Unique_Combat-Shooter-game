// UNIQUE COMBAT - Phase 06. Map markers for your team.
// AUTHORITY ROLE: the client asks, the server checks place and rate, and passes it on to living or watching team members only. Enemies never receive it.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Engine/NetSerialization.h"
#include "Rules/Map.h"
#include "Rules/Net.h"
#include "UCMarkers.generated.h"
UCLASS()
class UNIQUECOMBAT_API UUCMarkerComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCMarkerComponent();
	UFUNCTION(Server, Reliable) void ServerMark(FVector_NetQuantize10 At, uint8 Kind);
	UFUNCTION(Server, Reliable) void ServerClear();
	/** Player 0 to 255 is enough: the number is only used for colour and to replace the last one. */
	UFUNCTION(Client, Reliable) void ClientMark(int32 PlayerId, FVector_NetQuantize10 At, uint8 Kind);
	UFUNCTION(Client, Reliable) void ClientClear(int32 PlayerId);
	UCRules::FMarkers Markers;
	/** Puts a marker where the player looks, up to 300 m away. */
	void MarkAim(uint8 Kind);
private:
	template <class F> void ForTeam(F&& Each) const;
	/** Three at once, then one every two seconds. */
	UCRules::FTokenBucket Limit{3, 0.5};
};
