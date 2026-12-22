// UNIQUE COMBAT - Phase 16.8. Emotes, pings and quick chat: what the server checks before it accepts one and who may receive it.
// AUTHORITY ROLE: SERVER decides. The client only sends an id; the sender is the connection's own player, never a field in the message.
#pragma once
#include <algorithm>
#include <cstdint>
#include <deque>
#include <map>
#include <set>
#include <string>
#include <vector>
namespace UCRules {
enum class ECommsResult : uint8_t { Ok, NotOwned, NotEquipped, RateLimited, BadState, BadId, TooManyPings, OutOfBounds, Spoofed };
/** Emote: must be owned and in the equipped wheel (6 to 8 slots), the player alive and not downed, and not spamming. */
struct FEmoteGate
{
	std::deque<double> Recent; double MinGap = 1.5; int MaxPer10s = 8;
	ECommsResult Check(const std::string& EmoteId, const std::set<std::string>& Owned, const std::vector<std::string>& Wheel, bool bAlive, bool bDowned, double Now)
	{
		if (!bAlive || bDowned) return ECommsResult::BadState; if (!Owned.count(EmoteId)) return ECommsResult::NotOwned; if (std::find(Wheel.begin(), Wheel.end(), EmoteId) == Wheel.end()) return ECommsResult::NotEquipped;
		while (!Recent.empty() && Now - Recent.front() > 10) Recent.pop_front(); if ((!Recent.empty() && Now - Recent.back() < MinGap) || (int)Recent.size() >= MaxPer10s) return ECommsResult::RateLimited; Recent.push_back(Now); return ECommsResult::Ok;
	}
};
enum class EPing : uint8_t { Location, Enemy, Loot, Danger };
struct FPing { uint32_t Owner = 0; EPing Type = EPing::Location; double X = 0, Y = 0, Expires = 0; };
/** What a ping means depends on what the player aims at: an enemy, an item, a hazard, or just ground. */
inline EPing PingTypeFor(bool bEnemy, bool bLoot, bool bHazard) { return bEnemy ? EPing::Enemy : bLoot ? EPing::Loot : bHazard ? EPing::Danger : EPing::Location; }
inline double PingLifetime(EPing T) { return T == EPing::Enemy ? 5.0 : T == EPing::Danger ? 6.0 : 8.0; }
class FPingBoard
{
public:
	double MapHalfCm = 400000; int MaxPerPlayer = 3; double Cooldown = 0.5;
	/** Sender is the connection's player (ConnectionPlayer); a message that names somebody else is refused. */
	ECommsResult Place(uint32_t ConnectionPlayer, uint32_t ClaimedSender, EPing T, double X, double Y, double Now)
	{
		if (ConnectionPlayer != ClaimedSender) return ECommsResult::Spoofed; Expire(Now); if (std::abs(X) > MapHalfCm || std::abs(Y) > MapHalfCm || X != X || Y != Y) return ECommsResult::OutOfBounds;
		auto L = LastAt.find(ConnectionPlayer); if (L != LastAt.end() && Now - L->second < Cooldown) return ECommsResult::RateLimited;
		int Mine = 0; for (const FPing& P : Active) Mine += P.Owner == ConnectionPlayer; if (Mine >= MaxPerPlayer) { auto Old = std::find_if(Active.begin(), Active.end(), [&](const FPing& P) { return P.Owner == ConnectionPlayer; }); Active.erase(Old); }   // oldest one makes room
		LastAt[ConnectionPlayer] = Now; Active.push_back({ConnectionPlayer, T, X, Y, Now + PingLifetime(T)}); return ECommsResult::Ok;
	}
	void Expire(double Now) { Active.erase(std::remove_if(Active.begin(), Active.end(), [Now](const FPing& P) { return P.Expires <= Now; }), Active.end()); }
	/** Receivers: the sender's team only, minus anyone who blocked the sender, minus the sender. */
	static std::vector<uint32_t> Recipients(uint32_t Sender, const std::vector<uint32_t>& Team, const std::map<uint32_t, std::set<uint32_t>>& BlockedBy)
	{
		std::vector<uint32_t> R; for (uint32_t M : Team) { if (M == Sender) continue; auto B = BlockedBy.find(M); if (B != BlockedBy.end() && B->second.count(Sender)) continue; R.push_back(M); } return R;
	}
	std::vector<FPing> Active;
private:
	std::map<uint32_t, double> LastAt;
};
/** Quick chat is an id into a string table, so it is translated for every reader and cannot carry free text. */
inline int QuickChatCount() { return 24; }
inline ECommsResult CheckQuickChat(int Id, double& LastSent, double Now, double MinGap = 1.0)
{
	if (Id < 0 || Id >= QuickChatCount()) return ECommsResult::BadId; if (Now - LastSent < MinGap) return ECommsResult::RateLimited; LastSent = Now; return ECommsResult::Ok;
}
}
