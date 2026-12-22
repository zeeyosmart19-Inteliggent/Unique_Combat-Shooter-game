// Phase 03 automated tests (run: Session Frontend > Automation > "UniqueCombat.Movement").
#include "Misc/AutomationTest.h"
#include "Character/UCMovementTuning.h"

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FUCFallDamageCurveTest, "UniqueCombat.Movement.FallDamageCurve",
	EAutomationTestFlags::EditorContext | EAutomationTestFlags::ClientContext | EAutomationTestFlags::ProductFilter)

bool FUCFallDamageCurveTest::RunTest(const FString& Parameters)
{
	UUCMovementTuning* T = NewObject<UUCMovementTuning>();
	TestEqual(TEXT("No damage below start"), T->ComputeFallDamage(1000.f), 0.f);
	TestEqual(TEXT("Zero at start speed"), T->ComputeFallDamage(1100.f), 0.f);
	TestEqual(TEXT("40 damage at 2100"), T->ComputeFallDamage(2100.f), 40.f);
	TestEqual(TEXT("Linear midpoint 1600 = 20"), T->ComputeFallDamage(1600.f), 20.f);
	TestEqual(TEXT("100 just under lethal"), FMath::RoundToFloat(T->ComputeFallDamage(2999.99f)), 100.f);
	TestTrue(TEXT("Lethal above 3000"), T->ComputeFallDamage(3100.f) >= 1000.f);
	// monotonic
	float Prev = -1.f; bool bMono = true;
	for (float S = 0.f; S < 4000.f; S += 50.f) { const float D = T->ComputeFallDamage(S); if (D < Prev) bMono = false; Prev = D; }
	TestTrue(TEXT("Curve monotonic"), bMono);
	return true;
}

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FUCTuningDefaultsTest, "UniqueCombat.Movement.TuningDefaults",
	EAutomationTestFlags::EditorContext | EAutomationTestFlags::ClientContext | EAutomationTestFlags::ProductFilter)

bool FUCTuningDefaultsTest::RunTest(const FString& Parameters)
{
	const UUCMovementTuning* T = GetDefault<UUCMovementTuning>();
	TestEqual(TEXT("Walk"), T->WalkSpeed, 450.f);
	TestEqual(TEXT("Sprint"), T->SprintSpeed, 750.f);
	TestEqual(TEXT("Crouch"), T->CrouchSpeed, 250.f);
	TestTrue(TEXT("Slide max >= sprint*boost"), T->SlideMaxSpeed >= T->SprintSpeed * T->SlideEntrySpeedBoost);
	TestTrue(TEXT("Slide exit < min entry"), T->SlideExitSpeed < T->SlideMinSpeed);
	return true;
}
#endif
