// UNIQUE COMBAT - Phase 16.8. Quick chat: the client sends an id from a string table, the server checks it and passes it on to the team only.
// AUTHORITY ROLE: SERVER decides who receives it. No free text travels in this message, so it cannot carry abuse and is translated for every reader.
#pragma once
#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "Rules/Comms.h"
#include "UCQuickChat.generated.h"
UCLASS()
class UNIQUECOMBAT_API UUCQuickChatComponent : public UActorComponent
{
	GENERATED_BODY()
public:
	UUCQuickChatComponent();
	UFUNCTION(Server, Reliable) void ServerQuickChat(int32 Id);
	UFUNCTION(Client, Reliable) void ClientQuickChat(int32 SenderPlayerId, int32 Id);
	/** Called by the wheel widget. */
	void Say(int32 Id) { ServerQuickChat(Id); }
private:
	double LastSent = -10;
	UCRules::FTokenBucket Limit{4, 0.5};
};
