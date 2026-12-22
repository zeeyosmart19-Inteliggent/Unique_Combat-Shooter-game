#include "Audio/UCFeedback.h"
#include "Misc/PackageName.h"
#include "NiagaraComponentPoolMethodEnum.h"
#include "UObject/StrongObjectPtr.h"

const UUCFeedbackSet* UCCue::Set()
{
	static bool bTried = false;
	static TStrongObjectPtr<UUCFeedbackSet> S;
	if (!bTried && !IsRunningDedicatedServer()) { bTried = true; if (FPackageName::DoesPackageExist(TEXT("/Game/UC/Audio/DA_Feedback"))) S.Reset(LoadObject<UUCFeedbackSet>(nullptr, TEXT("/Game/UC/Audio/DA_Feedback.DA_Feedback"))); }
	return S.Get();
}
void UCCue::Play(const UObject* Context, FName Cue, const FVector& At, const FRotator& Facing, float Strength, float CullDistance)
{
	const UWorld* W = Context ? Context->GetWorld() : nullptr;
	const UUCFeedbackSet* S = Set();
	const FUCCue* C = S ? S->Cues.Find(Cue) : nullptr;
	if (!C || !W || W->GetNetMode() == NM_DedicatedServer) return;
	if (C->Sound) UGameplayStatics::PlaySoundAtLocation(W, C->Sound, At, FMath::Clamp(Strength, 0.f, 1.f));
	const APlayerController* PC = W->GetFirstPlayerController();
	FVector Eye = At; FRotator Unused; if (PC) PC->GetPlayerViewPoint(Eye, Unused);
	if (C->Effect && FVector::DistSquared(Eye, At) < FMath::Square(CullDistance))
		if (UNiagaraComponent* N = UNiagaraFunctionLibrary::SpawnSystemAtLocation(W, C->Effect, At, Facing, FVector(1), true, true, ENCPoolMethod::AutoRelease)) N->SetVariableFloat(TEXT("Strength"), Strength);
}
