#include "Match/UCQuickChat.h"
#include "Core/UCClasses.h"
#include "Engine/World.h"
#include "GameFramework/GameStateBase.h"

UUCQuickChatComponent::UUCQuickChatComponent() { SetIsReplicatedByDefault(true); }
void UUCQuickChatComponent::ServerQuickChat_Implementation(int32 Id)
{
	const double Now = GetWorld()->GetTimeSeconds();
	if (!Limit.Take(Now) || UCRules::CheckQuickChat(Id, LastSent, Now) != UCRules::ECommsResult::Ok) return;
	const APlayerController* Me = Cast<APlayerController>(GetOwner()); const AUCPlayerState* Mine = Me ? Me->GetPlayerState<AUCPlayerState>() : nullptr;
	if (!Mine || Mine->TeamId == INDEX_NONE) return;   // no team, no audience: quick chat is team only
	for (FConstPlayerControllerIterator It = GetWorld()->GetPlayerControllerIterator(); It; ++It)
	{
		const APlayerController* P = It->Get(); const AUCPlayerState* S = P ? P->GetPlayerState<AUCPlayerState>() : nullptr;
		if (!S || P == Me || S->TeamId != Mine->TeamId) continue;
		if (UUCQuickChatComponent* C = P->FindComponentByClass<UUCQuickChatComponent>()) C->ClientQuickChat(Mine->GetPlayerId(), Id);
	}
}
void UUCQuickChatComponent::ClientQuickChat_Implementation(int32 SenderPlayerId, int32 Id)
{
	if (Id < 0 || Id >= UCRules::QuickChatCount()) return;   // a modified server cannot make the client index outside its string table
	// The HUD shows StringTable "QuickChat" entry Id next to the sender's name; the widget reads it from the table, so it follows the player's language.
}
