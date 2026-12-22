#include "Character/UCTraversalTuning.h"

UCRules::FAirTuning UUCTraversalTuning::Air() const
{
	UCRules::FAirTuning T;
	T.FlareFall = FlareFallSpeed; T.DiveFall = DiveFallSpeed; T.FlareForward = FlareForwardSpeed; T.DiveForward = DiveForwardSpeed; T.DivePitch = DiveFullPitchDeg;
	T.FallAccel = VerticalAccel; T.SideAccel = HorizontalAccel; T.IdleForward = IdleForwardFraction;
	T.GlideForward = GlideForwardSpeed; T.GlideFall = GlideFallSpeed; T.GlideTurnDeg = GlideTurnDegPerSecond; T.GlideBankDeg = GlideBankDeg; T.FlareGlideFall = FlareGlideFallSpeed; T.FlareGlideForward = FlareGlideForwardSpeed;
	T.AutoDeploy = AutoDeployHeight; T.MinDeploy = MinDeployHeight; T.MinCut = FMath::Max(MinCutHeight, AutoDeployHeight);
	return T;
}
