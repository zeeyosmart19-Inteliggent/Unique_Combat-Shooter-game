// UNIQUE COMBAT - Phase 21. One data asset maps gameplay cues to sound and VFX. Client only; missing entries are silent.
#pragma once
#include "CoreMinimal.h"
#include "Engine/DataAsset.h"
#include "Engine/World.h"
#include "Kismet/GameplayStatics.h"
#include "NiagaraComponent.h"
#include "NiagaraFunctionLibrary.h"
#include "UCFeedback.generated.h"
class UUCFeedbackSet;
/** Plays a named cue from /Game/UC/Audio/DA_Feedback. Does nothing on servers, or while the asset or the entry is missing. Names: Docs/phases/21_audio_vfx.md. */
namespace UCCue
{
	UNIQUECOMBAT_API const UUCFeedbackSet* Set();
	/** Strength 0 to 1 sets volume and the effect's "Strength" value. Effects beyond CullDistance (cm) are skipped; they come from a pool. */
	UNIQUECOMBAT_API void Play(const UObject* Context, FName Cue, const FVector& At, const FRotator& Facing = FRotator::ZeroRotator, float Strength = 1.f, float CullDistance = 12000.f);
}
class UNiagaraSystem; class USoundBase;
USTRUCT(BlueprintType)
struct FUCCue
{
	GENERATED_BODY()
	UPROPERTY(EditAnywhere) TObjectPtr<USoundBase> Sound;
	UPROPERTY(EditAnywhere) TObjectPtr<UNiagaraSystem> Effect;
};
UCLASS(BlueprintType)
class UNIQUECOMBAT_API UUCFeedbackSet : public UPrimaryDataAsset
{
	GENERATED_BODY()
public:
	/** Cue names are listed in Docs/phases/21_audio_vfx.md. */
	UPROPERTY(EditAnywhere) TMap<FName, FUCCue> Cues;
	UFUNCTION(BlueprintCallable) void Play(const UObject* Context, FName Cue, FVector At, FRotator Facing) const
	{
		const UWorld* W = Context ? Context->GetWorld() : nullptr;
		const FUCCue* C = Cues.Find(Cue);
		if (!C || !W || W->GetNetMode() == NM_DedicatedServer) return;
		if (C->Sound) UGameplayStatics::PlaySoundAtLocation(W, C->Sound, At);
		if (C->Effect) UNiagaraFunctionLibrary::SpawnSystemAtLocation(W, C->Effect, At, Facing);
	}
};
