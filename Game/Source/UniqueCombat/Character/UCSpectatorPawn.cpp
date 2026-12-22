#include "Character/UCSpectatorPawn.h"
#include "GameFramework/GameStateBase.h"
#include "GameFramework/PlayerState.h"
#include "GameFramework/PlayerController.h"
#include "Engine/World.h"

int32 AUCSpectatorPawn::NextIndex(int32 Current, int32 Direction, int32 Count)
{
	if (Count <= 0) return INDEX_NONE;
	if (Current == INDEX_NONE) return Direction >= 0 ? 0 : Count - 1;
	const int32 Step = Direction >= 0 ? 1 : -1;
	return ((Current + Step) % Count + Count) % Count;
}

void AUCSpectatorPawn::CycleTarget(int32 Direction) { ServerCycleTarget(Direction); }

void AUCSpectatorPawn::ServerCycleTarget_Implementation(int32 Direction)
{
	APlayerController* PC = Cast<APlayerController>(GetController());
	AGameStateBase* GS = GetWorld() ? GetWorld()->GetGameState() : nullptr;
	if (!PC || !GS || (Direction != -1 && Direction != 1) || !CycleLimit.Take(GetWorld()->GetTimeSeconds())) return;

	TArray<APawn*> Candidates;
	for (APlayerState* PS : GS->PlayerArray)
		if (PS && PS->GetPawn() && PS->GetPawn() != this && PS->GetOwningController() != PC) Candidates.Add(PS->GetPawn());

	CurrentIndex = NextIndex(CurrentIndex, Direction, Candidates.Num());
	if (CurrentIndex != INDEX_NONE) PC->SetViewTargetWithBlend(Candidates[CurrentIndex], 0.25f);
}
