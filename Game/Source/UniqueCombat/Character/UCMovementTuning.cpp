#include "Character/UCMovementTuning.h"

float UUCMovementTuning::ComputeFallDamage(float ImpactSpeed) const { return UCRules::FallDamage(Fall(), ImpactSpeed); }
UCRules::FGroundTuning UUCMovementTuning::Ground() const { return {WalkSpeed, SprintSpeed, CrouchSpeed, BackwardMultiplier, StrafeMultiplier, SprintMaxAngleDeg, RecoverySpeedScale}; }
UCRules::FSlideTuning UUCMovementTuning::Slide() const { return {SlideMinSpeed, SlideExitSpeed, SlideMaxSpeed, SlideEntrySpeedBoost, SlideFriction, SlideSlopeFactor, SlideSteering, SlideMaxDuration, SlideCooldown}; }
UCRules::FFallTuning UUCMovementTuning::Fall() const { return {FallDamageStartSpeed, FallDamageMidSpeed, FallDamageMidDamage, FallDamageLethalSpeed, FallDamageLethalAmount, SoftLandMaxSpeed, HardLandMaxSpeed}; }
float UUCMovementTuning::EvalScale(const FRuntimeFloatCurve& Curve, float X)
{
	const FRichCurve* C = Curve.GetRichCurveConst();
	return C && C->GetNumKeys() > 0 ? FMath::Max(0.f, C->Eval(X)) : 1.f;
}
