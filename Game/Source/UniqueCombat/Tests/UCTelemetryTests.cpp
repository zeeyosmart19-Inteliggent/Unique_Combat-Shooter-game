// Session Frontend > Automation > "UniqueCombat.Telemetry". The same rules also run without Unreal in Tools/rules_tests.
#include "Core/UCTelemetry.h"
#include "Dom/JsonObject.h"
#include "Misc/AutomationTest.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FUCTelemetryPrivacyTest, "UniqueCombat.Telemetry.NoPrivateFields", EAutomationTestFlags::EditorContext | EAutomationTestFlags::ClientContext | EAutomationTestFlags::ProductFilter)
bool FUCTelemetryPrivacyTest::RunTest(const FString&)
{
	AddExpectedError(TEXT("dropped"), EAutomationExpectedErrorFlags::Contains, 0);
	AddExpectedError(TEXT("not in the catalogue"), EAutomationExpectedErrorFlags::Contains, 0);
	const TSharedPtr<FJsonObject> J = UUCTelemetrySubsystem::BuildEvent(TEXT("login"), {
		{TEXT("method"), TEXT("guest")}, {TEXT("ok"), TEXT("true")}, {TEXT("duration_ms"), TEXT("120")},
		{TEXT("email"), TEXT("a@b.example")}, {TEXT("authToken"), TEXT("abc")}, {TEXT("Token"), TEXT("abc")}}, TEXT("s"), 1);
	if (!TestTrue(TEXT("Event built"), J.IsValid())) return false;
	FString Text; FJsonSerializer::Serialize(J.ToSharedRef(), TJsonWriterFactory<>::Create(&Text));
	for (const TCHAR* Bad : {TEXT("email"), TEXT("oken"), TEXT("@")}) TestFalse(Bad, Text.Contains(Bad));
	TestTrue(TEXT("Typed bool"), J->GetBoolField(TEXT("ok")));
	TestEqual(TEXT("Typed number"), J->GetNumberField(TEXT("duration_ms")), 120.0);
	const TSharedPtr<FJsonObject> Hidden = UUCTelemetrySubsystem::BuildEvent(TEXT("login"), {{TEXT("method"), TEXT("a@b.example")}}, TEXT("s"), 1);
	TestFalse(TEXT("E-mail inside an allowed field"), Hidden->HasField(TEXT("method")));
	TestFalse(TEXT("Unknown event"), UUCTelemetrySubsystem::BuildEvent(TEXT("made_up"), {}, TEXT("s"), 1).IsValid());
	return true;
}
#endif
