#include "Match/UCMarkers.h"
#include "Audio/UCFeedback.h"
#include "Core/UCClasses.h"
#include "Engine/World.h"
#include "GameFramework/GameStateBase.h"

UUCMarkerComponent::UUCMarkerComponent() { SetIsReplicatedByDefault(true); }
template <class F> void UUCMarkerComponent::ForTeam(F&& Each) const
{
	const APlayerController* Me = Cast<APlayerController>(GetOwner());
	const AUCPlayerState* Mine = Me ? Me->GetPlayerState<AUCPlayerState>() : nullptr;
	if (!Mine) return;
	for (FConstPlayerControllerIterator It = GetWorld()->GetPlayerControllerIterator(); It; ++It)
	{
		const APlayerController* P = It->Get(); const AUCPlayerState* S = P ? P->GetPlayerState<AUCPlayerState>() : nullptr;
		if (!S || (P != Me && (S->TeamId == INDEX_NONE || S->TeamId != Mine->TeamId))) continue;
		if (UUCMarkerComponent* C = P->FindComponentByClass<UUCMarkerComponent>()) Each(*C, Mine->GetPlayerId());
	}
}
void UUCMarkerComponent::ServerMark_Implementation(FVector_NetQuantize10 At, uint8 Kind)
{
	if (!UCRules::IsMarkerValid(At.X, At.Y, Kind) || FMath::Abs(At.Z) > 100000.0 || !Limit.Take(GetWorld()->GetTimeSeconds())) return;
	ForTeam([&](UUCMarkerComponent& C, int32 Id) { C.ClientMark(Id, At, Kind); });
}
void UUCMarkerComponent::ServerClear_Implementation() { if (Limit.Take(GetWorld()->GetTimeSeconds())) ForTeam([](UUCMarkerComponent& C, int32 Id) { C.ClientClear(Id); }); }
void UUCMarkerComponent::ClientMark_Implementation(int32 PlayerId, FVector_NetQuantize10 At, uint8 Kind)
{
	if (!UCRules::IsMarkerValid(At.X, At.Y, Kind)) return;
	const double Now = GetWorld()->GetTimeSeconds(); const UCRules::EMarker K = static_cast<UCRules::EMarker>(Kind);
	Markers.Set({PlayerId, At.X, At.Y, Now + UCRules::MarkerSeconds(K), K}, Now);
	UCCue::Play(this, Kind == 1 ? TEXT("UI_Ping_Danger") : TEXT("UI_Ping"), At, FRotator::ZeroRotator, 0.6f);
}
void UUCMarkerComponent::ClientClear_Implementation(int32 PlayerId) { Markers.Clear(PlayerId); }
void UUCMarkerComponent::MarkAim(uint8 Kind)
{
	const APlayerController* P = Cast<APlayerController>(GetOwner());
	if (!P) return;
	FVector E; FRotator R; P->GetPlayerViewPoint(E, R);
	FHitResult H; const FVector To = E + R.Vector() * 30000.0;
	ServerMark(GetWorld()->LineTraceSingleByChannel(H, E, To, ECC_Visibility, FCollisionQueryParams(SCENE_QUERY_STAT(UCMark), false, P->GetPawn())) ? H.ImpactPoint : To, Kind);
}
