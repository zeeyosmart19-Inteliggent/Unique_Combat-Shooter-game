#include "Camera/UCSpringArm.h"
#include "Engine/World.h"
#include "Rules/Camera.h"

FVector UUCSpringArm::BlendLocations(const FVector& Desired, const FVector& TraceHit, bool bHitSomething, float Dt)
{
	const FVector Origin = PreviousArmOrigin;   // where the thin probe started this frame
	const float Want = FVector::Dist(Origin, Desired);
	if (Want < 1.f) return Desired;
	const float Hard = bHitSomething ? FVector::Dist(Origin, TraceHit) : Want;
	float Soft = Want;
	FCollisionQueryParams Q(SCENE_QUERY_STAT(UCSoftArm), false, GetOwner());
	FHitResult Hit;
	if (GetWorld()->SweepSingleByChannel(Hit, Origin, Desired, FQuat::Identity, ProbeChannel, FCollisionShape::MakeSphere(SoftProbeSize), Q) && !Hit.bStartPenetrating) Soft = Hit.Distance;
	if (Current < 0.f) Current = Want;
	Current = UCRules::StepArm(Current, Want, Hard, Soft, Dt);
	Fraction = Current / Want;
	return Origin + (Desired - Origin) * Fraction;
}
