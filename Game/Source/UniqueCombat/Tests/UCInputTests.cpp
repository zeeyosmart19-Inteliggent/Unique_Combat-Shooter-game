// Phase 03 input tests (Session Frontend > Automation > "UniqueCombat.Input"). Layout and conflict rules: Tools/rules_tests.
#include "Misc/AutomationTest.h"
#include "Character/UCAnimInstance.h"
#include "Character/UCInputConfig.h"
#include "Cosmetics/UCCosmeticComponent.h"
#include "InputMappingContext.h"
#include "Rules/Input.h"

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FUCInputConfigTest, "UniqueCombat.Input.DefaultConfig", EAutomationTestFlags::EditorContext | EAutomationTestFlags::ClientContext | EAutomationTestFlags::ProductFilter)
bool FUCInputConfigTest::RunTest(const FString&)
{
	const UUCInputConfig* C = UUCInputConfig::GetDefaultConfig();
	TestTrue(TEXT("Shared, so rebinding applies to every pawn"), C == UUCInputConfig::GetDefaultConfig());
	for (const UCRules::FBinding& B : UCRules::DefaultBindings())
	{
		const UInputAction* A = C->Find(UTF8_TO_TCHAR(B.Action));
		const UInputMappingContext* M = C->FindContext(static_cast<EUCInputContext>(B.Context));
		if (!TestNotNull(UTF8_TO_TCHAR(B.Action), A) || !TestNotNull(TEXT("Context"), M)) continue;
		TestEqual(TEXT("Rebindable"), A->GetPlayerMappableKeySettings() != nullptr, B.bRebindable);
		for (const char* Key : {B.Key, B.Pad}) if (*Key)
		{
			const FKey K(UTF8_TO_TCHAR(Key));
			TestTrue(FString::Printf(TEXT("%s is an engine key"), *K.ToString()), K.IsValid());
			TestTrue(TEXT("Mapped"), M->GetMappings().ContainsByPredicate([&](const FEnhancedActionKeyMapping& X) { return X.Action == A && X.Key == K; }));
		}
	}
	return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FUCAppearanceTest, "UniqueCombat.Cosmetics.Appearance", EAutomationTestFlags::EditorContext | EAutomationTestFlags::ClientContext | EAutomationTestFlags::ProductFilter)
bool FUCAppearanceTest::RunTest(const FString&)
{
	for (const UCRules::FAppearance& A : UCRules::AppearancePresets()) TestTrue(TEXT("Survives the replicated form"), FUCCharacterAppearance::From(A).ToRules() == A);
	FUCCharacterAppearance Wild; Wild.FaceMorphs.Init(255, 200); Wild.HairStyle = 250;
	TestTrue(TEXT("Wrong sizes and values are limited"), UCRules::Sanitise(Wild.ToRules()) == Wild.ToRules());
	return true;
}
#endif
