// Phase 05 automated tests (Session Frontend > Automation > "UniqueCombat.Traversal"). The rules themselves: Tools/rules_tests.
#include "Misc/AutomationTest.h"
#include "Camera/UCCameraRig.h"
#include "Character/UCSpectatorPawn.h"
#include "Character/UCTraversalTuning.h"

#if WITH_DEV_AUTOMATION_TESTS
#define UC_FLAGS EAutomationTestFlags::EditorContext | EAutomationTestFlags::ClientContext | EAutomationTestFlags::ProductFilter
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FUCTraversalTuningTest, "UniqueCombat.Traversal.Tuning", UC_FLAGS)
bool FUCTraversalTuningTest::RunTest(const FString&)
{
	const UUCTraversalTuning* T = GetDefault<UUCTraversalTuning>();
	const UCRules::FAirTuning A = T->Air(), Spec;
	TestEqual(TEXT("Terminal speed"), A.DiveFall, Spec.DiveFall);
	TestEqual(TEXT("80 km/h forward"), A.FlareForward * 0.036f, 80.f, 0.1f);
	TestEqual(TEXT("Opens at 120 m"), A.AutoDeploy, 12000.f);
	TestTrue(TEXT("Cutting is only possible above the automatic height"), A.MinCut >= A.AutoDeploy);
	TestEqual(TEXT("Glide forward"), A.GlideForward, 900.f); TestEqual(TEXT("Glide down"), A.GlideFall, 650.f);
	TestEqual(TEXT("Ledges from"), T->Ledge().Min, 50.f); TestEqual(TEXT("Ledges to"), T->Ledge().Max, 220.f);
	return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FUCCameraSpectateTest, "UniqueCombat.Traversal.CameraAndSpectate", UC_FLAGS)
bool FUCCameraSpectateTest::RunTest(const FString&)
{
	const UUCCameraRig* R = GetDefault<UUCCameraRig>();
	using P = UCRules::ECamPose;
	TestEqual(TEXT("One pose per state"), R->Poses.Num(), static_cast<int32>(P::Count));
	TestTrue(TEXT("Sprint widens"), R->ComputeTargetFOV(P::Sprint, 90.f, 0.f) > R->ComputeTargetFOV(P::Hip, 90.f, 0.f));
	TestTrue(TEXT("Falling widens more"), R->ComputeTargetFOV(P::Freefall, 90.f, 0.f) > R->ComputeTargetFOV(P::Sprint, 90.f, 0.f));
	TestTrue(TEXT("Aiming narrows"), R->ComputeTargetFOV(P::Ads, 90.f, 1.f) < 90.f);
	TestEqual(TEXT("Next wraps"), AUCSpectatorPawn::NextIndex(2, 1, 3), 0);
	TestEqual(TEXT("Empty list"), AUCSpectatorPawn::NextIndex(INDEX_NONE, 1, 0), (int32)INDEX_NONE);
	return true;
}
#endif
