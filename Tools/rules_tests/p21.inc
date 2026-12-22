// Phases 21 to 26 tests: audio mix, touch input, performance budgets, tutorial, localisation helpers.
#include "Rules/AudioMix.h"
#include "Rules/Touch.h"
#include "Rules/Perf.h"
#include "Rules/Tutorial.h"
#include "Rules/Loc.h"
static void Audio21() {
	OK(VoiceBudget(false) == 64 && VoiceBudget(true) == 32); OK(AudioPriority(EAudioClass::UI) > AudioPriority(EAudioClass::Ambience) && AudioPriority(EAudioClass::OwnWeapon) > AudioPriority(EAudioClass::EnemyWeapon));
	FVoicePool P(4); int Id = 1; for (EAudioClass C : {EAudioClass::Ambience, EAudioClass::Footstep, EAudioClass::Impact, EAudioClass::Ambience}) { FVoice V; V.Id = Id++; V.Class = C; OK(P.Request(V) == 0); }
	FVoice W; W.Id = 10; W.Class = EAudioClass::OwnWeapon; const int Stolen = P.Request(W); OK(Stolen == 1 || Stolen == 4); OK(P.Count() == 4);   // an ambience loop gives way to the player's own weapon
	FVoice Low; Low.Id = 11; Low.Class = EAudioClass::Ambience; Low.Distance = 9000; OK(P.Request(Low) == -1 && P.Count() == 4);   // a low voice cannot push out better ones
	P.Release(10); OK(P.Count() == 3);
	{ FVoicePool Big(64); int Fine = 0; for (int I = 0; I < 500; ++I) { FVoice V; V.Id = I + 1; V.Class = (EAudioClass)(I % 9); V.Distance = (I * 137) % 5000; Big.Request(V); Fine += (int)Big.Count() <= 64; } OK(Fine == 500); bool OwnKept = true; FVoicePool Q(8); for (int I = 0; I < 8; ++I) { FVoice V; V.Id = I + 1; V.Class = EAudioClass::OwnWeapon; Q.Request(V); } for (int I = 0; I < 50; ++I) { FVoice V; V.Id = 100 + I; V.Class = EAudioClass::Footstep; OwnKept = OwnKept && Q.Request(V) == -1; } OK(OwnKept); }
	OK(DistanceGain(0, 500, 5000) == 1 && DistanceGain(5000, 500, 5000) == 0 && DistanceGain(2750, 500, 5000) < DistanceGain(1000, 500, 5000)); OK(Near(OcclusionGain(1), 0.501, 0.002) && OcclusionGain(0) == 1 && OcclusionGain(5) == 0 && OcclusionLowpassHz(2) < OcclusionLowpassHz(1) && OcclusionLowpassHz(0) == 20000);
	OK(Near(GainToDb(DbToGain(-12)), -12, 1e-9)); FDucker D; D.bActive = true; double Last = 0; for (int I = 0; I < 10; ++I) Last = D.Tick(0.01); OK(Near(Last, -8, 1e-9)); D.bActive = false; OK(D.Tick(0.1) > -8 && D.Tick(0.1) < 0); for (int I = 0; I < 100; ++I) Last = D.Tick(0.05); OK(Last == 0);
	FMusicInputs In; In.bInLobby = true; OK(MusicTarget(In) == EMusic::Lobby); In = FMusicInputs(); OK(MusicTarget(In) == EMusic::Explore); In.bEnemyNear = true; OK(MusicTarget(In) == EMusic::Tension); In.bInCombat = true; OK(MusicTarget(In) == EMusic::Combat); In.bDead = true; OK(MusicTarget(In) == EMusic::Defeat); In.bWon = true; OK(MusicTarget(In) == EMusic::Victory);
	FMusicState M; M.Tick(0.1, EMusic::Lobby); OK(M.Now == EMusic::Lobby); M.Tick(0.1, EMusic::Drop); OK(M.Now == EMusic::Drop); M.Tick(10, EMusic::Explore); M.Tick(3, EMusic::Explore); OK(M.Now == EMusic::Explore);
	const int Before = M.Changes; for (int I = 0; I < 200; ++I) M.Tick(0.1, I % 10 < 5 ? EMusic::Combat : EMusic::Explore); OK(M.Changes - Before <= 3);   // flapping input does not flip the music every second
	M.Tick(0.1, EMusic::Defeat); OK(M.Now == EMusic::Defeat);
	OK((int)ESurface::Count == 12); for (int S = 0; S < 12; ++S) OK(SurfaceFromName(SurfaceName((ESurface)S)) == (ESurface)S); OK(SurfaceFromName("unknown_mat") == ESurface::Concrete && SurfaceFromName("stone") == ESurface::Rock);
	OK(FootstepRangeCm(false, true, ESurface::Sand) < FootstepRangeCm(false, false, ESurface::Sand) && FootstepRangeCm(false, false, ESurface::Sand) < FootstepRangeCm(true, false, ESurface::Sand) && FootstepRangeCm(true, false, ESurface::Metal) > FootstepRangeCm(true, false, ESurface::Snow));
	std::vector<double> Sine; for (int I = 0; I < 4800; ++I) Sine.push_back(0.5 * std::sin(I * 0.1)); OK(Near(RmsDb(Sine), -9.03, 0.05) && RmsDb({}) == -180);
}
static void Touch22() {
	FTouchRouter R; R.Width = 1280; R.SetZones({{"stick", ETouchRole::MoveStick, 0, 300, 400, 420, 0}, {"fire", ETouchRole::Button, 1000, 400, 120, 120, 1}, {"jump", ETouchRole::Button, 1100, 300, 100, 100, 1}});
	OK(R.Down(1, 100, 500) == "stick" && R.Down(2, 1050, 450) == "fire" && R.Down(3, 700, 200) == "look" && R.Fingers() == 3); OK(R.Down(4, 100, 100).empty());   // top-left of the screen is not a control: no stray look
	OK(R.Of(1) == "stick" && R.Of(2) == "fire"); R.Up(2); OK(R.Of(2).empty() && R.Fingers() == 2); OK(R.Down(5, 1050, 450) == "fire"); R.Cancel(); OK(R.Fingers() == 0);
	FVirtualStick S; OK(S.Update(5, 0, 0.016).Mag == 0); const FStickOut Half = S.Update(45, 0, 0.016); OK(Half.Mag > 0.15 && Half.Mag < 0.5 && Half.Y == 0 && Half.X > 0); const FStickOut Left = S.Update(-60, 0, 0.016); OK(Left.X < 0);
	FStickOut Full; for (int I = 0; I < 30; ++I) Full = S.Update(90, 0, 0.016); OK(Full.Mag >= 0.999 && Full.bSprintLatched); OK(S.Update(900, 900, 0.016).Mag <= 1.0 && S.Update(std::nan(""), 0, 0.016).Mag == 0); S.Update(1, 0, 0.016); OK(!S.Update(30, 0, 0.016).bSprintLatched);
	OK(DragToDegrees(100, 1) == 12 && DragToDegrees(100000, 1) == 45 && DragToDegrees(-100000, 1) == -45);
	FAimAssist A; OK(AimAssistPull(A, 3, 1500, true, true, 0.016) > 0 && AimAssistPull(A, 3, 1500, false, true, 0.016) == 0 && AimAssistPull(A, 3, 1500, true, false, 0.016) == 0 && AimAssistPull(A, 3, 9000, true, true, 0.016) == 0 && AimAssistPull(A, 20, 1500, true, true, 0.016) == 0);
	OK(AimAssistPull(A, 6, 1500, true, true, 0.016) <= A.MaxPullDegPerSec * 0.016 + 1e-12 && AimAssistPull(A, -3, 100, true, true, 0.016) < 0); OK(AimAssistReportOk(0.35, true, false) && !AimAssistReportOk(0.9, true, false) && !AimAssistReportOk(0.1, false, false) && AimAssistReportOk(0, false, false) && !AimAssistReportOk(-1, true, false));
	OK(GyroDegrees(0.1, 1, 0.016) == 0 && Near(GyroDegrees(50, 1.2, 0.01), 0.6, 1e-12));
	const std::map<std::string, std::pair<double, double>> Base = {{"fire", {96, 96}}, {"jump", {80, 80}}, {"stick", {160, 160}}};
	OK(ValidateTouchLayout({{"fire", 1100, 400, 1, 0.8}, {"jump", 950, 300, 1, 0.8}, {"stick", 60, 400, 1, 0.8}}, 1280, 720, Base).empty());
	OK(!ValidateTouchLayout({{"fire", 1250, 400, 1, 0.8}}, 1280, 720, Base).empty()); OK(!ValidateTouchLayout({{"fire", 100, 100, 0.3, 0.8}}, 1280, 720, Base).empty()); OK(!ValidateTouchLayout({{"fire", 100, 100, 1, 0.05}}, 1280, 720, Base).empty());
	OK(!ValidateTouchLayout({{"fire", 100, 100, 1, 0.8}, {"jump", 120, 120, 1, 0.8}}, 1280, 720, Base).empty()); OK(!ValidateTouchLayout({{"ghost", 1, 1, 1, 1}}, 1280, 720, Base).empty()); OK(!ValidateTouchLayout({{"fire", 1, 1, 1, 1}, {"fire", 500, 500, 1, 1}}, 1280, 720, Base).empty()); OK(!ValidateTouchLayout({{"fire", std::nan(""), 1, 1, 1}}, 1280, 720, Base).empty());
	FInputDeviceTracker T; OK(!T.Input(EInputDevice::Gamepad, 0.1, 0) && T.Now == EInputDevice::KeyboardMouse); OK(T.Input(EInputDevice::Gamepad, 0.8, 5) && T.Now == EInputDevice::Gamepad); OK(!T.Input(EInputDevice::KeyboardMouse, 1, 5.5)); OK(!T.Input(EInputDevice::KeyboardMouse, 5, 5.2) && T.Switches == 1); OK(T.Input(EInputDevice::KeyboardMouse, 5, 7) && T.Switches == 2);
}
static void Perf23() {
	const auto& B = TierBudgets(); OK(B.size() == 7); for (const FTierBudget& X : B) { OK(BudgetIsConsistent(X)); OK(BudgetFor(X.Tier).Tier == X.Tier); }
	OK(ClassifyDevice(false, false, 32000, 90) == EDeviceTier::PcHigh && ClassifyDevice(false, false, 8000, 50) == EDeviceTier::PcMid && ClassifyDevice(false, false, 4000, 10) == EDeviceTier::PcLow && ClassifyDevice(false, false, 0, 0) == EDeviceTier::PcLow);
	OK(ClassifyDevice(true, false, 12000, 90) == EDeviceTier::PhoneHigh && ClassifyDevice(true, false, 6000, 50) == EDeviceTier::PhoneMid && ClassifyDevice(true, false, 3000, 20) == EDeviceTier::PhoneLow && ClassifyDevice(true, true, 8000, 80) == EDeviceTier::Tablet);
	OK(ThermalPlan(EThermal::Nominal, 60, 85).FpsCap == 60 && ThermalPlan(EThermal::Serious, 60, 85).FpsCap == 30 && ThermalPlan(EThermal::Serious, 60, 85).bWarn && ThermalPlan(EThermal::Critical, 60, 85).RenderScalePct == 50 && ThermalPlan(EThermal::Fair, 60, 52).RenderScalePct == 50);
	FThermalController C; C.Tick(5, EThermal::Serious); OK(C.Level == EThermal::Nominal); C.Tick(6, EThermal::Serious); OK(C.Level == EThermal::Fair); C.Tick(11, EThermal::Serious); OK(C.Level == EThermal::Serious);   // steps, never a jump
	C.Tick(20, EThermal::Nominal); OK(C.Level == EThermal::Serious); C.Tick(11, EThermal::Nominal); OK(C.Level == EThermal::Fair); const int Ch = C.Changes; for (int I = 0; I < 100; ++I) C.Tick(1, I % 2 ? EThermal::Nominal : EThermal::Critical); OK(C.Changes == Ch);   // flicker changes nothing
	std::vector<double> Ms(1000, 16.0); for (int I = 0; I < 12; ++I) Ms[I * 80] = 60; const FFrameStats S = Analyse(Ms, 33); OK(S.Hitches == 12 && S.Worst == 60 && Near(S.P95, 16, 1e-9) && S.P99 > 16 - 1e-9 && S.Avg > 16);
	OK(Analyse({}, 33).Avg == 0); OK(Analyse({5}, 33).P99 == 5);
	FPerfSample Base{16.0, 18.0, 3000}; OK(PerfRegression(Base, {16.1, 18.2, 3050}).empty() && PerfRegression(Base, {17.2, 18, 3000}) == std::vector<std::string>({"p95"}) && PerfRegression(Base, {16, 22, 3000}) == std::vector<std::string>({"p99"}) && PerfRegression(Base, {16, 18, 3200}) == std::vector<std::string>({"memory"}) && PerfRegression(Base, {10, 10, 100}).empty());
	OK(PackageProblems({{"base", 150, true}, {"map", 120, false}}, 200, 300).empty() && PackageProblems({{"base", 150, true}, {"core", 80, true}}, 200, 300).size() == 1 && PackageProblems({{"x", 400, false}}, 200, 300).size() == 1);
	OK(MipDropsNeeded(100, {40, 40}) == 0 && MipDropsNeeded(100, {80, 80}) == 1 && MipDropsNeeded(10, {400, 400}) == 4 && MipDropsNeeded(0.0001, {1e9}) == 8);
}
static void Tutorial26() {
	FTutorial T; OK(T.Step == ETutStep::Move && !T.Did(ETutStep::Shoot) && T.Did(ETutStep::Move) && T.Step == ETutStep::Look && T.Completed == 1);
	for (int S = (int)ETutStep::Look; S < (int)ETutStep::Done; ++S) OK(T.Did((ETutStep)S)); OK(T.Finished() && T.Completed == 14 && !T.Did(ETutStep::Move) && T.Save() == 100);
	FTutorial U; U.Tick(24); OK(!U.ShowHint()); U.Tick(2); OK(U.ShowHint() && !U.OfferSkip()); U.Tick(70); OK(U.OfferSkip()); U.SkipStep(); OK(U.Step == ETutStep::Look && U.StepTime == 0 && U.Skipped.count(0) && U.Completed == 0);
	U.SkipAll(); OK(U.Finished() && U.bSkippedAll && U.MayQueueFirstMatch()); FTutorial V; OK(!V.MayQueueFirstMatch()); V.Load(5); OK(V.Step == ETutStep::Equip && !V.MayQueueFirstMatch()); V.Load(9); OK(V.MayQueueFirstMatch()); V.Load(100); OK(V.Finished()); V.Load(-3); OK(V.Step == ETutStep::Move); V.Load(77); OK(V.Step == ETutStep::Move);
	for (int S = 0; S < (int)ETutStep::Count; ++S) OK(std::string(TutKey((ETutStep)S)).rfind("tut.", 0) == 0);
}
static void Loc26() {
	OK(Placeholders("Hello {Name}, you have {Count} items") == std::vector<std::string>({"Name", "Count"}) && Placeholders("none").empty() && Placeholders("broken {x").empty());
	OK(PlaceholdersMatch("{A} wins {B}", "{B} gagne {A}") && !PlaceholdersMatch("{A}", "{A} {B}") && !PlaceholdersMatch("{A}", "{a}"));
	const std::string P = Pseudo("Play {Mode}"); OK(P.front() == '[' && P.back() == ']' && P.find("{Mode}") != std::string::npos && PlaceholdersMatch("Play {Mode}", P) && Utf8Length(P) >= Utf8Length("Play {Mode}") + 3); OK(Utf8Length(Pseudo("Hello World")) >= (size_t)(11 * 1.4));
	OK(PluralOf(EPluralRule::English, 1) == EPlural::One && PluralOf(EPluralRule::English, 0) == EPlural::Other && PluralOf(EPluralRule::French, 0) == EPlural::One && PluralOf(EPluralRule::French, 2) == EPlural::Other);
	OK(PluralOf(EPluralRule::Slavic, 1) == EPlural::One && PluralOf(EPluralRule::Slavic, 21) == EPlural::One && PluralOf(EPluralRule::Slavic, 3) == EPlural::Few && PluralOf(EPluralRule::Slavic, 12) == EPlural::Many && PluralOf(EPluralRule::Slavic, 25) == EPlural::Many && PluralOf(EPluralRule::Slavic, 22) == EPlural::Few);
	OK(PluralOf(EPluralRule::Arabic, 0) == EPlural::Zero && PluralOf(EPluralRule::Arabic, 2) == EPlural::Two && PluralOf(EPluralRule::Arabic, 5) == EPlural::Few && PluralOf(EPluralRule::Arabic, 15) == EPlural::Many && PluralOf(EPluralRule::None, 1) == EPlural::Other);
	OK(GroupDigits(1234567, ",") == "1,234,567" && GroupDigits(999, ".") == "999" && GroupDigits(-1000, ".") == "-1.000" && GroupDigits(0, ",") == "0"); OK(ClockText(65) == "1:05" && ClockText(0) == "0:00" && ClockText(-4) == "0:00" && ClockText(600) == "10:00");
	OK(IsRtl("ar") && IsRtl("he-IL") && !IsRtl("en") && !IsRtl("ja"));
}
static void Phase21() { Audio21(); Touch22(); Perf23(); Tutorial26(); Loc26(); }
