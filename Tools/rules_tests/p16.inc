// Phase 16 tests: settings, entry flow, play button, purchase flow, notifications, equips, comms, HUD layout.
#include "Rules/Settings.h"
#include "Rules/UiFlow.h"
#include "Rules/Comms.h"
#include "Rules/Hud.h"
static void Settings16() {
	OK(SettingDefs().size() >= 45);
	{ std::set<std::string> Ids; for (const FSettingDef& D : SettingDefs()) { OK(Ids.insert(D.Id).second); OK(D.Min <= D.Default && D.Default <= D.Max); OK(D.Min < D.Max); } }
	FSettings S; OK(!S.Dirty()); OK(S.Set("fov", 500) == 110 && S.Set("fov", -3) == 80 && S.Set("fov", 95.5) == 95.5);
	OK(S.Set("vsync", 0.7) == 1 && S.Set("vsync", 0.2) == 0 && S.Set("frame_limit", 2.6) == 3 && S.Set("vol_master", 7) == 1 && S.Set("text_scale", 0.1) == 1.0);
	OK(S.Set("fov", std::nan("")) == 90); S.Set("fov", 95.5); S.Set("vsync", 1); S.Set("frame_limit", 3); OK(std::isnan(S.Set("no_such_setting", 1))); OK(S.Dirty()); OK(S.ChangedIds().size() >= 3);
	const std::string T = S.Serialize(); FSettings R; OK(R.Load(T) > 0); OK(R.Get("fov") == S.Get("fov") && R.Get("frame_limit") == 3 && R.GetBool("vsync")); OK(!R.Dirty());   // survives a restart
	FSettings V1; OK(V1.Load("v1;sens=2.5;fov=95;ghost=1;vol_music=abc") == 2); OK(V1.Get("look_sens") == 2.5 && V1.Get("fov") == 95 && V1.Get("vol_music") == 0.6);   // old name migrated, junk ignored
	FSettings Bad; OK(Bad.Load("garbage") == 0 && Bad.Get("fov") == 90); OK(Bad.Load("v2;fov=9999;look_sens=-4;render_scale=0.01") == 3 && Bad.Get("fov") == 110 && Bad.Get("look_sens") == 0.1 && Bad.Get("render_scale") == 0.5);
	S.ResetTab("video"); OK(S.IsDefault("video") && S.Get("frame_limit") == 1); OK(S.Get("text_scale") == 1.0); S.Set("hud_scale", 1.2); S.DiscardChanges(); OK(S.Get("hud_scale") == 1 && !S.Dirty());
	// display change reverts after 15 s unless confirmed
	FSettings D; FDisplayRevert Rv; Rv.Begin(D, {"resolution_index", "window_mode"}, 100); D.Set("resolution_index", 9); D.Set("window_mode", 2);
	OK(!Rv.Tick(D, 114.9) && D.Get("resolution_index") == 9 && Rv.Remaining(110) == 5); OK(Rv.Tick(D, 115) && D.Get("resolution_index") == 0 && D.Get("window_mode") == 0 && !Rv.bActive);
	Rv.Begin(D, {"resolution_index"}, 200); D.Set("resolution_index", 4); Rv.Confirm(); OK(!Rv.Tick(D, 999) && D.Get("resolution_index") == 4);
	// every setting says whether it applies live; display ones need Apply
	OK(FindSetting("resolution_index")->Apply == EApply::OnApply && FindSetting("fov")->Apply == EApply::Live);
	// key conflicts
	FKeyBindings B; OK(B.Bind("ground", "jump", "Space").empty()); OK(B.Bind("ground", "crouch", "C").empty()); OK(B.Bind("ground", "slide", "Space") == "jump"); OK(B.Find("ground", "slide").empty());
	OK(B.Bind("vehicle", "handbrake", "Space").empty()); OK(B.Conflicts().empty()); OK(B.Bind("ground", "interact", "E").empty() && B.Bind("ground", "revive", "E").empty()); OK(B.Conflicts().empty());
	OK(B.Bind("ground", "slide", "Space", true).empty() && B.Find("ground", "slide") == "Space" && B.Find("ground", "jump") == ""); B.Unbind("ground", "slide"); OK(B.Find("ground", "slide").empty());
	// accessibility maths: colours from the theme (ink #0B1622, sea-glass #2FD6C3, ember #FF7A3D, warm white #F4F1EA)
	const uint32_t Ink = 0x0B1622, Teal = 0x2FD6C3, Ember = 0xFF7A3D, White = 0xF4F1EA;
	OK(ContrastRatio(0x000000, 0xFFFFFF) > 20.9 && ContrastRatio(White, White) == 1.0);
	OK(ContrastRatio(White, Ink) >= 4.5 && ContrastRatio(Teal, Ink) >= 4.5 && ContrastRatio(Ember, Ink) >= 4.5);
	OK(ContrastRatio(White, Ember) < 4.5);   // finding: warm white text on the ember button fails; button labels must be ink
	OK(ContrastRatio(Ink, Ember) >= 4.5);
	std::printf("  contrast: white/ink %.1f teal/ink %.1f ember/ink %.1f white/ember %.1f (needs 4.5)\n", ContrastRatio(White, Ink), ContrastRatio(Teal, Ink), ContrastRatio(Ember, Ink), ContrastRatio(White, Ember));
	OK(TouchTargetOk(48, 48) && !TouchTargetOk(47.9, 60)); OK(FitsAfterGrowth(100, 140) && !FitsAfterGrowth(100, 139) && !FitsAfterGrowth(100, 200, 2.0) && FitsAfterGrowth(70, 200, 2.0));
}
static void Flow16() {
	OK(EntryHasNoDeadEnds());
	OK(EntryNext(EEntry::Splash, EEntryEvent::Done) == EEntry::UpdateCheck && EntryNext(EEntry::UpdateCheck, EEntryEvent::UpdateNeeded) == EEntry::UpdateRequired && EntryNext(EEntry::UpdateCheck, EEntryEvent::NetworkFail) == EEntry::Offline);
	OK(EntryNext(EEntry::Offline, EEntryEvent::Retry) == EEntry::UpdateCheck && EntryNext(EEntry::Offline, EEntryEvent::PlayOffline) == EEntry::Lobby && EntryNext(EEntry::Maintenance, EEntryEvent::Retry) == EEntry::UpdateCheck);
	OK(EntryNext(EEntry::Login, EEntryEvent::LoginFailed) == EEntry::Login && EntryNext(EEntry::Login, EEntryEvent::LoggedIn) == EEntry::Terms && EntryNext(EEntry::Terms, EEntryEvent::TermsDeclined) == EEntry::Login && EntryNext(EEntry::NameSelect, EEntryEvent::NameRejected) == EEntry::NameSelect && EntryNext(EEntry::NameSelect, EEntryEvent::NameOk) == EEntry::Lobby);
	for (int S = 0; S <= (int)EEntry::Quit; ++S) OK(EntryNext((EEntry)S, EEntryEvent::QuitPressed) == EEntry::Quit);   // quitting always works, also on "update required"
	OK(std::string(NameProblem("ab")) == "name.too_short" && std::string(NameProblem("abcdefghijklmnopq")) == "name.too_long" && std::string(NameProblem("bad name")) == "name.bad_character" && std::string(NameProblem("Nova_7")).empty() && std::string(NameProblem("a\xc3\xa9z")) == "name.bad_character");
	OK(NeedsTerms(2, 3) && !NeedsTerms(3, 3) && NeedsTerms(0, 1));
	for (const char* C : {"bad_credentials", "account_locked", "mfa_required", "bad_otp", "slow_down", "too_young", "parental_consent_required", "username_taken", "username_not_allowed", "bad_email", "weak_password", "version_mismatch", "banned", "queue_closed", "region_unavailable", "not_enough_coins", "already_owned", "not_in_shop", "price_changed", "link_collision", "revoked_token"}) OK(std::string(ErrorKey(C)) != "err.generic");
	OK(std::string(ErrorKey("something_new")) == "err.generic");
	// play button
	FPlayInput I; OK(PlayView(I).State == EPlay::Play && PlayView(I).bCanPress);
	I.bInParty = true; I.PartySize = 2; I.ModeCap = 4; I.bAllReady = false; OK(PlayView(I).State == EPlay::WaitingForParty && !PlayView(I).bCanPress); I.bAllReady = true; OK(PlayView(I).State == EPlay::Play);
	I.PartySize = 4; I.ModeCap = 2; OK(PlayView(I).State == EPlay::TooLarge && std::string(PlayView(I).WhyKey) == "play.party_too_large");   // the reason is shown
	I.bLeader = false; I.PartySize = 2; I.ModeCap = 4; OK(PlayView(I).State == EPlay::Ready); I.bSearching = true; OK(PlayView(I).State == EPlay::Searching && !PlayView(I).bCanCancel);   // only the leader cancels
	I.bLeader = true; OK(PlayView(I).bCanCancel); I.bFound = true; OK(PlayView(I).State == EPlay::MatchFound); I.bConnecting = true; OK(PlayView(I).State == EPlay::Connecting && !PlayView(I).bCanPress);
	FQueueWatch W; W.Begin(0); W.Heard(10); OK(!W.Stuck(39.9) && W.Elapsed(20) == 20); OK(W.Stuck(40.1) && !W.bSearching && !W.Stuck(100));   // never stuck on a spinner
	// purchase flow
	FPurchaseFlow P; P.Open("outfit.x", 800, 2000); OK(P.State == EBuy::Review); const uint32_t G = P.Generation();
	OK(P.Confirm("key-1") == "key-1" && P.Confirm("key-2").empty() && P.Sent == 1);   // double click sends once
	P.OnConnectionLost(G); OK(P.State == EBuy::ConnectionLost); OK(P.Confirm("key-3") == "key-1" && P.Sent == 2);   // retry reuses the first key: the server charges once
	OK(P.OnResult(G, "ok", 1200, 800) && P.State == EBuy::Success && P.BalanceShown == 1200); OK(!P.OnResult(G, "not_enough_coins", 0, 0) && P.State == EBuy::Success);
	P.Open("outfit.y", 800, 100); const uint32_t G2 = P.Generation(); P.Confirm("k"); P.Close(); OK(!P.OnResult(G2, "ok", 5, 800) && P.State == EBuy::Idle);   // late answer after closing the screen
	P.Open("a", 800, 100); const uint32_t G3 = P.Generation(); P.Confirm("k"); OK(P.OnResult(G3, "not_enough_coins", 100, 800) && P.State == EBuy::NotEnough && P.BalanceShown == 100);
	for (auto Pair : std::vector<std::pair<const char*, EBuy>>{{"already_owned", EBuy::Owned}, {"not_in_shop", EBuy::Rotated}, {"unknown_item", EBuy::Rotated}, {"weird", EBuy::Failed}}) { P.Open("a", 1, 1); const uint32_t X = P.Generation(); P.Confirm("k"); P.OnResult(X, Pair.first, 1, 1); OK(P.State == Pair.second); }
	P.Open("a", 800, 1000); const uint32_t G4 = P.Generation(); P.Confirm("k4"); OK(P.OnResult(G4, "price_changed", 1000, 900) && P.State == EBuy::PriceChanged && P.PriceShown == 900); P.AcceptNewPrice(); OK(P.Confirm("k5") == "k5");   // a new price is a new decision with a new key
	// notifications
	FNotifications N(3); OK(N.Push("a", "friend", 1) && !N.Push("a", "friend", 2) && N.Unread() == 1); N.Hold("b", "party", 3); N.Hold("a", "friend", 3); OK(N.Unread() == 1 && N.Flush() == 1 && N.Unread() == 2); N.MarkRead("a"); OK(N.Unread() == 1);
	N.Push("c", "x", 4); N.Push("d", "x", 5); OK(N.All().size() == 3 && N.All().front().Id == "b");   // oldest read one was dropped, unread ones kept
	N.MarkAllRead(); OK(N.Unread() == 0); OK(!N.Push("a", "friend", 9));   // a trimmed notice is still not delivered twice
	// optimistic equip
	FOptimisticEquip E; E.Equipped["outfit"] = "old"; const uint32_t A = E.Equip("outfit", "new1"); OK(E.Get("outfit") == "new1"); OK(E.Reject(A) && E.Get("outfit") == "old"); OK(!E.Reject(A));
	const uint32_t B1 = E.Equip("outfit", "n1"), B2 = E.Equip("outfit", "n2"), B3 = E.Equip("glider", "g1"); E.Confirm(B1); OK(E.Reject(B2) && E.Get("outfit") == "n1" && E.Get("glider") == "g1"); E.Confirm(B3);
	int Shown = 0; for (int I2 = 0; I2 < 400 && Shown != 1234; ++I2) Shown = StepCounter(Shown, 1234, 0.016); OK(Shown == 1234); OK(StepCounter(50, 10, 1) == 10);
}
static void Comms16() {
	FEmoteGate G; const std::set<std::string> Own = {"e1", "e2", "e3"}; const std::vector<std::string> Wheel = {"e1", "e2"};
	OK(G.Check("e1", Own, Wheel, true, false, 0) == ECommsResult::Ok); OK(G.Check("e1", Own, Wheel, true, false, 0.5) == ECommsResult::RateLimited); OK(G.Check("e2", Own, Wheel, true, false, 2) == ECommsResult::Ok);
	OK(G.Check("e9", Own, Wheel, true, false, 5) == ECommsResult::NotOwned); OK(G.Check("e3", Own, Wheel, true, false, 5) == ECommsResult::NotEquipped); OK(G.Check("e1", Own, Wheel, false, false, 5) == ECommsResult::BadState); OK(G.Check("e1", Own, Wheel, true, true, 5) == ECommsResult::BadState);
	FEmoteGate H; H.MinGap = 0; int Ok = 0; for (int I = 0; I < 20; ++I) Ok += H.Check("e1", Own, Wheel, true, false, I * 0.1) == ECommsResult::Ok; OK(Ok == 8);   // 8 per 10 seconds
	FPingBoard P; OK(P.Place(7, 8, EPing::Enemy, 0, 0, 0) == ECommsResult::Spoofed); OK(P.Place(7, 7, EPing::Enemy, 1e9, 0, 0) == ECommsResult::OutOfBounds && P.Place(7, 7, EPing::Enemy, std::nan(""), 0, 0) == ECommsResult::OutOfBounds);
	OK(P.Place(7, 7, EPing::Loot, 100, 100, 0) == ECommsResult::Ok && P.Place(7, 7, EPing::Loot, 100, 100, 0.2) == ECommsResult::RateLimited); for (int I = 1; I <= 4; ++I) P.Place(7, 7, EPing::Location, I, I, I); OK(P.Active.size() == 3);   // oldest dropped, never more than 3
	P.Expire(100); OK(P.Active.empty()); OK(PingTypeFor(true, true, true) == EPing::Enemy && PingTypeFor(false, true, true) == EPing::Loot && PingTypeFor(false, false, true) == EPing::Danger && PingTypeFor(false, false, false) == EPing::Location);
	OK(PingLifetime(EPing::Enemy) < PingLifetime(EPing::Location));
	const std::map<uint32_t, std::set<uint32_t>> Blocked = {{3, {7}}}; const auto R = FPingBoard::Recipients(7, {7, 2, 3, 4}, Blocked); OK(R == std::vector<uint32_t>({2, 4}));   // team only, not the sender, not who blocked
	double Last = -10; OK(CheckQuickChat(5, Last, 0) == ECommsResult::Ok && CheckQuickChat(5, Last, 0.5) == ECommsResult::RateLimited && CheckQuickChat(24, Last, 9) == ECommsResult::BadId && CheckQuickChat(-1, Last, 9) == ECommsResult::BadId && CheckQuickChat(23, Last, 9) == ECommsResult::Ok);
}
static void Hud16() {
	struct Shape { const char* Name; double Aspect, Height; bool Phone; };
	const Shape Shapes[] = {{"16:9 1080", 16.0 / 9, 1080, false}, {"16:9 720", 16.0 / 9, 720, false}, {"16:10", 16.0 / 10, 800, false}, {"21:9", 21.0 / 9, 1080, false}, {"4:3", 4.0 / 3, 768, false}, {"phone 19.5:9", 19.5 / 9, 390, true}, {"phone 20:9", 20.0 / 9, 360, true}, {"phone 16:9", 16.0 / 9, 411, true}, {"tablet 4:3", 4.0 / 3, 834, false}};
	std::printf("  HUD largest scale that fits (slider stops here):"); double WorstDesktop = 9, WorstPhone = 9;
	for (const Shape& Sh : Shapes) {
		FScreenDp S{Sh.Aspect * Sh.Height, Sh.Height, Sh.Phone ? 44.0 : 0, Sh.Phone ? 44.0 : 0, 0, Sh.Phone ? 12.0 : 0};
		const double Max = MaxHudScale(S); std::printf(" %s=%.2f", Sh.Name, Max); (Sh.Phone ? WorstPhone : WorstDesktop) = std::min(Sh.Phone ? WorstPhone : WorstDesktop, Max);
		for (double Scale : {0.7, 0.85, 1.0}) if (Scale <= Max) OK(HudProblems(S, LayoutHud(S, Scale)).empty());
		OK(HudProblems(S, LayoutHud(S, 0.7)).empty());   // the smallest scale always fits
		OK(HudProblems(S, LayoutHud(S, Max)).empty());
		const auto Placed = LayoutHud(S, Max); OK(Placed.size() == 13);
	}
	std::printf("\n"); OK(WorstDesktop >= 1.0 && WorstPhone >= 0.7);
	FScreenDp Tiny{300, 150, 0, 0, 0, 0}; OK(!HudProblems(Tiny, LayoutHud(Tiny, 1.4)).empty()); OK(Overlaps({0, 0, 10, 10}, {5, 5, 10, 10}) && !Overlaps({0, 0, 10, 10}, {10, 0, 10, 10}) && Overlaps({0, 0, 10, 10}, {10, 0, 10, 10}, 1));
}
static void Phase16() { Settings16(); Flow16(); Comms16(); Hud16(); }
