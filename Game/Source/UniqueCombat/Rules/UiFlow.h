// UNIQUE COMBAT - Phase 16. Front-end logic without the engine: entry flow, play button states, queue watchdog, purchase flow with a retry-safe key, notifications, optimistic equips.
// AUTHORITY ROLE: CLIENT only. Every number the player sees (price, balance, ownership, queue result) comes from the server; this code only decides what to show and what to send.
#pragma once
#include <algorithm>
#include <cstdint>
#include <deque>
#include <map>
#include <set>
#include <string>
#include <vector>
namespace UCRules {
// ----- entry flow (splash, update check, login, terms, name)
enum class EEntry : uint8_t { Splash, UpdateCheck, UpdateRequired, Maintenance, Offline, Login, Terms, NameSelect, Lobby, Quit };
enum class EEntryEvent : uint8_t { Done, UpdateNeeded, MaintenanceOn, NetworkFail, Retry, LoggedIn, LoginFailed, TermsAccepted, TermsDeclined, NameOk, NameRejected, OpenStore, QuitPressed, PlayOffline };
inline EEntry EntryNext(EEntry S, EEntryEvent E)
{
	using S_ = EEntry; using E_ = EEntryEvent;
	if (E == E_::QuitPressed) return S_::Quit;
	switch (S)
	{
	case S_::Splash: return E == E_::Done ? S_::UpdateCheck : S;
	case S_::UpdateCheck: return E == E_::UpdateNeeded ? S_::UpdateRequired : E == E_::MaintenanceOn ? S_::Maintenance : E == E_::NetworkFail ? S_::Offline : E == E_::Done ? S_::Login : S;
	case S_::UpdateRequired: return S;                       // the only ways out are OpenStore (leaves the game) and Quit
	case S_::Maintenance: return E == E_::Retry ? S_::UpdateCheck : S;
	case S_::Offline: return E == E_::Retry ? S_::UpdateCheck : E == E_::PlayOffline ? S_::Lobby : S;   // offline mode: practice range and settings only
	case S_::Login: return E == E_::LoggedIn ? S_::Terms : E == E_::NetworkFail ? S_::Offline : S;       // LoginFailed stays here and shows the error
	case S_::Terms: return E == E_::TermsAccepted ? S_::NameSelect : E == E_::TermsDeclined ? S_::Login : S;
	case S_::NameSelect: return E == E_::NameOk ? S_::Lobby : S;
	default: return S;
	}
}
/** A flow has no dead end if from every state the player can still reach the lobby or leave the game. */
inline bool EntryHasNoDeadEnds()
{
	for (int S = 0; S <= (int)EEntry::Quit; ++S) { std::set<int> Seen{S}; std::vector<int> Todo{S}; bool Ok = false;
		while (!Todo.empty() && !Ok) { const int C = Todo.back(); Todo.pop_back(); if (C == (int)EEntry::Lobby || C == (int)EEntry::Quit) { Ok = true; break; }
			for (int E = 0; E <= (int)EEntryEvent::PlayOffline; ++E) { const int N = (int)EntryNext((EEntry)C, (EEntryEvent)E); if (!Seen.count(N)) { Seen.insert(N); Todo.push_back(N); } } }
		if (!Ok) return false; }
	return true;
}
/** Names: 3 to 16 letters, digits or underscore. Returns an empty string when fine, otherwise the string-table key to show. "Taken" comes from the server, never from here. */
inline const char* NameProblem(const std::string& N)
{
	if (N.size() < 3) return "name.too_short"; if (N.size() > 16) return "name.too_long";
	for (char C : N) if (!((C >= 'a' && C <= 'z') || (C >= 'A' && C <= 'Z') || (C >= '0' && C <= '9') || C == '_')) return "name.bad_character";
	return "";
}
/** Terms and privacy acceptance carries a version: a newer text must be accepted again. */
inline bool NeedsTerms(int AcceptedVersion, int CurrentVersion) { return AcceptedVersion < CurrentVersion; }
/** Server error code to string-table key. Every code the services can answer has a message; unknown codes get a generic one with the code for support. */
inline const char* ErrorKey(const std::string& Code)
{
	static const std::map<std::string, const char*> M = {
		{"bad_credentials", "err.bad_credentials"}, {"account_locked", "err.account_locked"}, {"mfa_required", "err.mfa_required"}, {"bad_otp", "err.bad_otp"}, {"slow_down", "err.slow_down"}, {"too_young", "err.too_young"}, {"parental_consent_required", "err.parental_consent"},
		{"username_taken", "name.taken"}, {"username_not_allowed", "name.not_allowed"}, {"bad_username", "name.bad_character"}, {"bad_email", "err.bad_email"}, {"bad_password", "err.bad_password"}, {"weak_password", "err.weak_password"},
		{"version_mismatch", "queue.version"}, {"banned", "queue.banned"}, {"queue_closed", "queue.closed"}, {"region_unavailable", "queue.region"}, {"no_match", "queue.no_match"}, {"party_too_large_for_mode", "party.too_large"}, {"waiting_for_party", "party.waiting"},
		{"not_enough_coins", "shop.not_enough"}, {"already_owned", "shop.owned"}, {"not_in_shop", "shop.rotated"}, {"price_changed", "shop.price_changed"}, {"purchase_velocity", "shop.slow_down"}, {"new_account_limit", "shop.new_account"}, {"unknown_item", "shop.rotated"},
		{"link_collision", "err.link_collision"}, {"revoked_token", "err.signed_out"}, {"expired_token", "err.signed_out"}, {"device_mismatch", "err.signed_out"}, {"reuse_detected", "err.signed_out"}, {"internal", "err.generic"}};
	auto I = M.find(Code); return I == M.end() ? "err.generic" : I->second;
}
// ----- play button
enum class EPlay : uint8_t { Play, Ready, WaitingForParty, Searching, MatchFound, Connecting, TooLarge };
struct FPlayInput { bool bInParty = false, bLeader = true; int PartySize = 1, ModeCap = 1; bool bAllReady = true, bSearching = false, bFound = false, bConnecting = false; };
struct FPlayView { EPlay State = EPlay::Play; const char* WhyKey = ""; bool bCanPress = true, bCanCancel = false; };
inline FPlayView PlayView(const FPlayInput& I)
{
	FPlayView V;
	if (I.bConnecting) { V.State = EPlay::Connecting; V.bCanPress = false; return V; }
	if (I.bFound) { V.State = EPlay::MatchFound; V.bCanPress = false; return V; }
	if (I.bSearching) { V.State = EPlay::Searching; V.bCanPress = false; V.bCanCancel = I.bLeader; if (!I.bLeader) V.WhyKey = "play.leader_cancels"; return V; }
	if (I.bInParty && !I.bLeader) { V.State = EPlay::Ready; V.WhyKey = "play.leader_starts"; return V; }   // pressing toggles ready; only the leader starts
	if (I.PartySize > I.ModeCap) { V.State = EPlay::TooLarge; V.bCanPress = false; V.WhyKey = "play.party_too_large"; return V; }
	if (I.bInParty && !I.bAllReady) { V.State = EPlay::WaitingForParty; V.bCanPress = false; V.WhyKey = "play.waiting_party"; return V; }
	return V;
}
/** Queue watchdog: the server confirms the search about every 5 seconds; with nothing heard for 30 seconds the UI leaves the Searching state with an error instead of spinning forever. */
struct FQueueWatch
{
	bool bSearching = false; double Started = 0, LastHeard = 0; double Timeout = 30;
	void Begin(double Now) { bSearching = true; Started = LastHeard = Now; }
	void Heard(double Now) { LastHeard = Now; }
	void End() { bSearching = false; }
	double Elapsed(double Now) const { return bSearching ? Now - Started : 0; }
	/** True once, when the search must be dropped. */
	bool Stuck(double Now) { if (bSearching && Now - LastHeard > Timeout) { bSearching = false; return true; } return false; }
};
// ----- purchase flow
enum class EBuy : uint8_t { Idle, Review, Processing, Success, NotEnough, Owned, Rotated, PriceChanged, ConnectionLost, Failed };
/** One item, one attempt. The key is made once and reused for every retry of the same attempt, so the server charges once. Closing the screen makes late answers harmless. */
class FPurchaseFlow
{
public:
	void Open(const std::string& Item, int Price, int Balance) { ++Gen; State = EBuy::Review; ItemId = Item; PriceShown = Price; BalanceShown = Balance; Key.clear(); Sent = 0; }
	/** Returns the key to send, or an empty string when nothing must be sent (double click, wrong state). */
	std::string Confirm(const std::string& NewKey) { if (State != EBuy::Review && State != EBuy::ConnectionLost) return ""; if (Key.empty()) Key = NewKey; State = EBuy::Processing; ++Sent; return Key; }
	void OnConnectionLost(uint32_t ForGen) { if (ForGen == Gen && State == EBuy::Processing) State = EBuy::ConnectionLost; }
	/** Server answer: code "ok" or an error code, plus the real balance and price. Late answers for an old attempt are ignored. Returns true when the screen state changed. */
	bool OnResult(uint32_t ForGen, const std::string& Code, int ServerBalance, int ServerPrice)
	{
		if (ForGen != Gen || State != EBuy::Processing) return false;
		if (Code == "ok") { State = EBuy::Success; BalanceShown = ServerBalance; return true; }
		State = Code == "not_enough_coins" ? EBuy::NotEnough : Code == "already_owned" ? EBuy::Owned : Code == "not_in_shop" || Code == "unknown_item" ? EBuy::Rotated : Code == "price_changed" ? EBuy::PriceChanged : EBuy::Failed;
		if (State == EBuy::PriceChanged) { PriceShown = ServerPrice; Key.clear(); }   // a new price is a new decision: back to review with a fresh key next time
		BalanceShown = ServerBalance; return true;
	}
	void AcceptNewPrice() { if (State == EBuy::PriceChanged) State = EBuy::Review; }
	void Close() { ++Gen; State = EBuy::Idle; }
	uint32_t Generation() const { return Gen; }
	EBuy State = EBuy::Idle; std::string ItemId, Key; int PriceShown = 0, BalanceShown = 0, Sent = 0;
private:
	uint32_t Gen = 0;
};
// ----- notifications
struct FNotice { std::string Id, Kind; double At = 0; bool bRead = false; };
class FNotifications
{
public:
	explicit FNotifications(size_t Max = 100) : MaxKept(Max) {}
	/** Each id is delivered once, even if the server sends it again after a reconnect. Returns true when it is new. */
	bool Push(const std::string& Id, const std::string& Kind, double At) { if (Seen.count(Id)) return false; Seen.insert(Id); Items.push_back({Id, Kind, At, false}); Trim(); return true; }
	/** While offline, notices wait here and are shown in order when the connection returns. */
	void Hold(const std::string& Id, const std::string& Kind, double At) { Offline.push_back({Id, Kind, At, false}); }
	int Flush() { int N = 0; for (const FNotice& I : Offline) if (Push(I.Id, I.Kind, I.At)) ++N; Offline.clear(); return N; }
	int Unread() const { int N = 0; for (const FNotice& I : Items) N += I.bRead ? 0 : 1; return N; }
	void MarkRead(const std::string& Id) { for (FNotice& I : Items) if (I.Id == Id) I.bRead = true; }
	void MarkAllRead() { for (FNotice& I : Items) I.bRead = true; }
	const std::deque<FNotice>& All() const { return Items; }
private:
	void Trim() { while (Items.size() > MaxKept) { auto It = std::find_if(Items.begin(), Items.end(), [](const FNotice& N) { return N.bRead; }); Items.erase(It == Items.end() ? Items.begin() : It); } }
	size_t MaxKept; std::deque<FNotice> Items, Offline; std::set<std::string> Seen;
};
// ----- optimistic equip with rollback
class FOptimisticEquip
{
public:
	/** Shows the new item at once and remembers what was there. Returns the request number to send. */
	uint32_t Equip(const std::string& Slot, const std::string& Item) { const uint32_t N = ++Seq; Pending.push_back({N, Slot, Item, Equipped[Slot]}); Equipped[Slot] = Item; return N; }
	void Confirm(uint32_t N) { Pending.erase(std::remove_if(Pending.begin(), Pending.end(), [N](const P& X) { return X.N == N; }), Pending.end()); }
	/** Server refused: undo this request and every later one for the same slot, newest first. Returns true when something was rolled back. */
	bool Reject(uint32_t N)
	{
		auto It = std::find_if(Pending.begin(), Pending.end(), [N](const P& X) { return X.N == N; }); if (It == Pending.end()) return false;
		const std::string Slot = It->Slot; for (auto J = Pending.rbegin(); J != Pending.rend(); ++J) if (J->Slot == Slot && J->N >= N) Equipped[Slot] = J->Before;
		Pending.erase(std::remove_if(Pending.begin(), Pending.end(), [&](const P& X) { return X.Slot == Slot && X.N >= N; }), Pending.end()); return true;
	}
	std::string Get(const std::string& Slot) const { auto I = Equipped.find(Slot); return I == Equipped.end() ? "" : I->second; }
	std::map<std::string, std::string> Equipped;
private:
	struct P { uint32_t N; std::string Slot, After, Before; }; std::vector<P> Pending; uint32_t Seq = 0;
};
/** Currency counter animation: moves toward the server value and always lands exactly on it. */
inline int StepCounter(int Shown, int Target, double Dt, double PerSecond = 800) { const int Step = (int)std::max(1.0, PerSecond * Dt); return Shown < Target ? std::min(Target, Shown + Step) : std::max(Target, Shown - Step); }
}
