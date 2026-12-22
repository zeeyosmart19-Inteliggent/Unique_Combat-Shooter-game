// UNIQUE COMBAT - Phase 15. Join ticket check for the dedicated server, byte-compatible with Services/tickets/tickets.mjs (HS256 JWT).
// AUTHORITY ROLE: SERVER only. The match key reaches the server as an Agones annotation (uc/match-key); clients never see it.
#pragma once
#include "Rules/Crypto.h"
#include <cstdint>
#include <set>
#include <string>
namespace UCRules {
inline bool Base64UrlDecode(const std::string& In, std::string& Out)
{
	Out.clear(); uint32_t Acc = 0; int Bits = 0;
	for (char C : In) { int V; if (C >= 'A' && C <= 'Z') V = C - 'A'; else if (C >= 'a' && C <= 'z') V = C - 'a' + 26; else if (C >= '0' && C <= '9') V = C - '0' + 52; else if (C == '-') V = 62; else if (C == '_') V = 63; else return false; Acc = (Acc << 6) | V; Bits += 6; if (Bits >= 8) { Bits -= 8; Out.push_back((char)((Acc >> Bits) & 0xFF)); } }
	return true;
}
inline std::string Base64UrlEncode(const std::string& In)
{
	static const char* T = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"; std::string Out; uint32_t Acc = 0; int Bits = 0;
	for (unsigned char C : In) { Acc = (Acc << 8) | C; Bits += 8; while (Bits >= 6) { Bits -= 6; Out.push_back(T[(Acc >> Bits) & 63]); } }
	if (Bits) Out.push_back(T[(Acc << (6 - Bits)) & 63]); return Out;
}
/** Pulls "key":"text" or "key":number out of the small flat JSON the ticket carries. Returns false when absent. */
inline bool JsonField(const std::string& J, const std::string& Key, std::string& Out)
{
	const std::string K = "\"" + Key + "\":"; const size_t P = J.find(K); if (P == std::string::npos) return false; size_t I = P + K.size();
	if (I < J.size() && J[I] == '"') { const size_t E = J.find('"', I + 1); if (E == std::string::npos) return false; Out = J.substr(I + 1, E - I - 1); return true; }
	size_t E = I; while (E < J.size() && (J[E] == '-' || (J[E] >= '0' && J[E] <= '9'))) ++E; if (E == I) return false; Out = J.substr(I, E - I); return true;
}
enum class ETicket : uint8_t { Ok, Malformed, BadSignature, WrongMatch, Expired, Duplicate };
struct FTicketClaims { std::string Player, Jti; int32_t Team = 0; };
/** Seen holds the jti values already accepted in this match; a ticket works once. */
inline ETicket VerifyJoinTicket(const std::string& Token, const std::string& MatchKey, const std::string& MatchId, int64_t NowSec, std::set<std::string>& Seen, FTicketClaims& Out)
{
	const size_t A = Token.find('.'), B = A == std::string::npos ? A : Token.find('.', A + 1); if (A == std::string::npos || B == std::string::npos || Token.find('.', B + 1) != std::string::npos) return ETicket::Malformed;
	const std::string Signed = Token.substr(0, B), Sig = Token.substr(B + 1); std::string Want = Base64UrlEncode(Raw(HmacSha256(MatchKey, Signed)));
	if (!SameSecret(Want, Sig)) return ETicket::BadSignature;
	std::string Head, Body, V; if (!Base64UrlDecode(Token.substr(0, A), Head) || !Base64UrlDecode(Token.substr(A + 1, B - A - 1), Body)) return ETicket::Malformed;
	if (!JsonField(Head, "alg", V) || V != "HS256") return ETicket::Malformed;
	std::string Mid, Pid, Jti, Exp, Team; if (!JsonField(Body, "mid", Mid) || !JsonField(Body, "pid", Pid) || !JsonField(Body, "jti", Jti) || !JsonField(Body, "exp", Exp) || Pid.empty()) return ETicket::Malformed;
	if (Mid != MatchId) return ETicket::WrongMatch; if (std::stoll(Exp) < NowSec) return ETicket::Expired; if (Seen.count(Jti)) return ETicket::Duplicate;
	Seen.insert(Jti); Out.Player = Pid; Out.Jti = Jti; Out.Team = JsonField(Body, "team", Team) ? std::stoi(Team) : 0; return ETicket::Ok;
}
}
