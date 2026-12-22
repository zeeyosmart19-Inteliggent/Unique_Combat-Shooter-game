// UNIQUE COMBAT - Phase 26.2. Text checks that need no engine: placeholder agreement between languages, pseudo-localisation, expansion, plural rules, number and time formatting.
// AUTHORITY ROLE: CLIENT only.
#pragma once
#include <algorithm>
#include <cstdint>
#include <set>
#include <string>
#include <vector>
namespace UCRules {
/** Placeholders look like {Name}. Returns them in order. */
inline std::vector<std::string> Placeholders(const std::string& S) { std::vector<std::string> R; size_t P = 0; while ((P = S.find('{', P)) != std::string::npos) { const size_t E = S.find('}', P); if (E == std::string::npos) break; R.push_back(S.substr(P + 1, E - P - 1)); P = E + 1; } return R; }
/** A translation is acceptable if it uses exactly the same placeholders as the source (order may differ). */
inline bool PlaceholdersMatch(const std::string& Src, const std::string& Tr) { auto A = Placeholders(Src), B = Placeholders(Tr); std::sort(A.begin(), A.end()); std::sort(B.begin(), B.end()); return A == B; }
/** Pseudo-localisation: accents the letters, pads 40% and brackets the text, so untranslated or cut-off strings show at once. Placeholders are left alone. */
inline std::string Pseudo(const std::string& S)
{
	static const char* Map[26] = {"\xc3\xa5", "\xc6\x80", "\xc3\xa7", "\xc3\xb0", "\xc3\xa9", "\xc6\x92", "\xc4\x9d", "\xc4\xa5", "\xc3\xae", "\xc4\xb5", "\xc4\xb7", "\xc4\xbc", "\xe1\xb8\xbf", "\xc3\xb1", "\xc3\xb6", "\xc3\xbe", "q", "\xc5\x99", "\xc5\xa1", "\xc5\xa3", "\xc3\xbb", "v", "\xc5\xb5", "x", "\xc3\xbd", "\xc5\xbe"};
	std::string O = "["; bool In = false; size_t Letters = 0; for (char C : S) { if (C == '{') In = true; if (!In && C >= 'a' && C <= 'z') { O += Map[C - 'a']; ++Letters; } else if (!In && C >= 'A' && C <= 'Z') { O += Map[C - 'A']; ++Letters; } else O += C; if (C == '}') In = false; }
	O.append((size_t)(Letters * 0.4 + 0.5), '~'); O += "]"; return O;
}
inline size_t Utf8Length(const std::string& S) { size_t N = 0; for (unsigned char C : S) N += (C & 0xC0) != 0x80; return N; }
/** Plural category for the languages we plan: English-like (1 vs other), French-like (0 and 1 singular), Russian-like (one, few, many), Arabic-like six forms, and no plural (Japanese, Korean, Chinese). */
enum class EPlural : uint8_t { Zero, One, Two, Few, Many, Other };
enum class EPluralRule : uint8_t { English, French, Slavic, Arabic, None };
inline EPlural PluralOf(EPluralRule R, long long N)
{
	const long long A = N < 0 ? -N : N;
	switch (R) {
	case EPluralRule::English: return A == 1 ? EPlural::One : EPlural::Other;
	case EPluralRule::French: return A == 0 || A == 1 ? EPlural::One : EPlural::Other;
	case EPluralRule::Slavic: { const long long M10 = A % 10, M100 = A % 100; if (M10 == 1 && M100 != 11) return EPlural::One; if (M10 >= 2 && M10 <= 4 && !(M100 >= 12 && M100 <= 14)) return EPlural::Few; return EPlural::Many; }
	case EPluralRule::Arabic: { if (A == 0) return EPlural::Zero; if (A == 1) return EPlural::One; if (A == 2) return EPlural::Two; const long long M100 = A % 100; if (M100 >= 3 && M100 <= 10) return EPlural::Few; if (M100 >= 11) return EPlural::Many; return EPlural::Other; }
	case EPluralRule::None: return EPlural::Other; }
	return EPlural::Other;
}
/** Groups digits with the separator of the language; the caller passes it (comma, dot, narrow space). */
inline std::string GroupDigits(long long N, const std::string& Sep) { std::string D = std::to_string(N < 0 ? -N : N), O; for (size_t I = 0; I < D.size(); ++I) { if (I && (D.size() - I) % 3 == 0) O += Sep; O += D[I]; } return (N < 0 ? "-" : "") + O; }
/** Match time as m:ss, with the seconds always two digits. */
inline std::string ClockText(int Seconds) { if (Seconds < 0) Seconds = 0; const int M = Seconds / 60, S = Seconds % 60; return std::to_string(M) + ":" + (S < 10 ? "0" : "") + std::to_string(S); }
/** Right-to-left scripts: a layout must mirror. The check only says which language codes need it. */
inline bool IsRtl(const std::string& Lang) { static const std::set<std::string> R = {"ar", "he", "fa", "ur"}; return R.count(Lang.substr(0, 2)) > 0; }
}
