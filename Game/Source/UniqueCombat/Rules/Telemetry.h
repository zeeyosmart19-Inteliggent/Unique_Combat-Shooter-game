// UNIQUE COMBAT - Engine-free telemetry privacy rules. Allow-list first, then pattern checks as a second barrier.
#pragma once
#include <cctype>
#include <cstdint>
#include <cstring>
#include <string>
#include "Rules/TelemetrySchema.h"
namespace UCRules {
inline const FTelemetryEvent* FindEvent(const std::string& Name) { for (const FTelemetryEvent& E : TelemetryEvents) if (Name == E.Name) return &E; return nullptr; }
inline const FTelemetryField* FindField(const std::string& Event, const std::string& Field) { for (const FTelemetryField& F : TelemetryFields) if (Event == F.Event && Field == F.Name) return &F; return nullptr; }

/** True when a field name suggests personal data or a credential, whatever its spelling: "E-Mail", "authToken", "IP_address". */
inline bool IsForbiddenKey(const std::string& Key)
{
	std::string K; for (const unsigned char C : Key) if (std::isalnum(C)) K += static_cast<char>(std::tolower(C));
	for (const char* Bad : {"email", "mail", "token", "password", "passwd", "secret", "authorization", "ticket", "devicekey", "serverkey", "apikey", "cookie", "ipaddress", "phone", "username", "playername", "playerid", "realname", "birth", "latitude", "longitude"})
		if (K.find(Bad) != std::string::npos) return true;
	return K == "ip" || K == "auth" || K == "jwt";
}
inline bool IsUuid(const std::string& S)
{
	if (S.size() != 36) return false;
	for (std::size_t i = 0; i < 36; ++i) if ((i == 8 || i == 13 || i == 18 || i == 23) ? S[i] != '-' : !std::isxdigit(static_cast<unsigned char>(S[i]))) return false;
	return true;
}
/** True when a value looks like an e-mail, a credential or an IPv4 address. UUIDs (match and session ids) are fine. */
inline bool LooksSensitive(const std::string& V)
{
	const std::size_t At = V.find('@');
	if (At != std::string::npos && At > 0 && V.find('.', At) != std::string::npos) return true;
	std::string L; for (const unsigned char C : V) L += static_cast<char>(std::tolower(C));
	if (L.find("bearer ") != std::string::npos || L.find("ticket=") != std::string::npos) return true;
	std::size_t Start = 0;
	for (std::size_t i = 0; i <= V.size(); ++i)
	{
		const bool bWord = i < V.size() && (std::isalnum(static_cast<unsigned char>(V[i])) || V[i] == '-' || V[i] == '_');
		if (bWord) continue;
		const std::string Run = V.substr(Start, i - Start);
		bool bDigit = false; for (const unsigned char C : Run) bDigit |= std::isdigit(C) != 0;
		if (Run.size() >= 24 && bDigit && !IsUuid(Run)) return true;
		Start = i + 1;
	}
	for (std::size_t i = 0; i < V.size(); ++i)   // a.b.c.d with each part 0-255 and not part of a longer number
	{
		if (!std::isdigit(static_cast<unsigned char>(V[i])) || (i > 0 && (std::isdigit(static_cast<unsigned char>(V[i - 1])) || V[i - 1] == '.'))) continue;
		std::size_t P = i; int Parts = 0;
		while (Parts < 4)
		{
			int N = 0, Digits = 0; while (P < V.size() && std::isdigit(static_cast<unsigned char>(V[P])) && Digits < 4) { N = N * 10 + (V[P++] - '0'); ++Digits; }
			if (!Digits || Digits > 3 || N > 255) break;
			if (++Parts < 4) { if (P >= V.size() || V[P] != '.') break; ++P; }
		}
		if (Parts == 4 && (P >= V.size() || (V[P] != '.' && !std::isdigit(static_cast<unsigned char>(V[P]))))) return true;
	}
	return false;
}
/** The single gate every field passes through before it is queued. */
inline bool MaySend(const std::string& Event, const std::string& Field, const std::string& Value) { return FindField(Event, Field) && !IsForbiddenKey(Field) && !LooksSensitive(Value) && Value.size() <= 128; }
/** Same answer for a whole session, so sampled sessions are complete. */
inline bool IsSampled(const std::string& Session, const std::string& Event, double Rate)
{
	if (Rate >= 1.0) return true;
	if (!(Rate > 0.0)) return false;
	std::uint32_t H = 2166136261u; for (const unsigned char C : Session + '/' + Event) { H ^= C; H *= 16777619u; }
	H ^= H >> 16; H *= 0x85ebca6bu; H ^= H >> 13; H *= 0xc2b2ae35u; H ^= H >> 16;
	return H / 4294967296.0 < Rate;
}
/** 0 = the player has not been asked yet, 1 = allowed, 2 = refused. Servers hold no player choice: they send match data only. */
inline bool MayCollect(int Choice, bool bRequireConsent, bool bServer) { return bServer || Choice == 1 || (Choice == 0 && !bRequireConsent); }
}
