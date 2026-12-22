// UNIQUE COMBAT - Phase 06. Time of day and weather as pure functions of match seed and server time.
// Every machine computes the same sky, so nothing has to be sent after the first replication. Looks only: no gameplay rule reads this.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
namespace UCRules {
constexpr double DaySeconds = 24 * 60;        // one day lasts 24 minutes: one hour per minute
constexpr double WeatherSeconds = 240, WeatherBlend = 60;
enum class EWeather : uint8_t { Clear, Overcast, Rain, Fog, Sandstorm, Lightning, Count };
struct FWeather { float Cloud, Rain, Fog, Sand, Wet, Wind, Lightning; };
inline FWeather WeatherLook(EWeather W)
{
	static const FWeather T[] = {{.2f, 0, .05f, 0, 0, .2f, 0}, {.75f, 0, .15f, 0, .1f, .35f, 0}, {.9f, .7f, .35f, 0, 1, .5f, 0}, {.6f, 0, 1, 0, .4f, .1f, 0}, {.4f, 0, .5f, 1, 0, 1, 0}, {1, 1, .4f, 0, 1, .8f, 1}};
	return T[static_cast<int>(W) % static_cast<int>(EWeather::Count)];
}
inline uint32_t SkyHash(uint32_t Seed, uint32_t N) { uint32_t H = Seed * 374761393u + N * 668265263u; H = (H ^ (H >> 13)) * 1274126177u; return H ^ (H >> 16); }
inline double SkyUnit(uint32_t Seed, uint32_t N) { return (SkyHash(Seed, N) & 0xFFFFFF) / 16777216.0; }
/** Matches start between 08:00 and 14:00. */
inline double HourAt(uint32_t Seed, double Time) { const double H = 8 + 6 * SkyUnit(Seed, 9001) + std::max(0.0, Time) / DaySeconds * 24; return H - 24 * std::floor(H / 24); }
inline bool IsNightHour(double H) { return H < 5.5 || H >= 19.5; }
/** Degrees above the horizon, negative at night. */
inline double SunHeight(double Hour) { return std::sin((Hour - 6) / 12 * 3.14159265358979) * 65; }
/** 0 at night to 1 in daylight, with a soft dusk. */
inline double Daylight(double Hour) { return std::clamp((SunHeight(Hour) + 4) / 14, 0.0, 1.0); }
inline EWeather WeatherBlock(uint32_t Seed, int Block)
{
	if (Block <= 0) return EWeather::Clear;   // the drop always has clear weather
	const double R = SkyUnit(Seed, static_cast<uint32_t>(Block)); return R < .40 ? EWeather::Clear : R < .65 ? EWeather::Overcast : R < .80 ? EWeather::Rain : R < .90 ? EWeather::Fog : R < .95 ? EWeather::Sandstorm : EWeather::Lightning;
}
/** Forced: developer override, or Count for the normal schedule. */
inline FWeather WeatherAt(uint32_t Seed, double Time, EWeather Forced = EWeather::Count)
{
	if (Forced != EWeather::Count) return WeatherLook(Forced);
	Time = std::max(0.0, Time); const int B = static_cast<int>(Time / WeatherSeconds); double T = std::clamp((Time - B * WeatherSeconds) / WeatherBlend, 0.0, 1.0); T = T * T * (3 - 2 * T);
	const FWeather A = WeatherLook(WeatherBlock(Seed, B - 1)), C = WeatherLook(WeatherBlock(Seed, B)); const auto L = [T](float X, float Y) { return static_cast<float>(X + (Y - X) * T); };
	return {L(A.Cloud, C.Cloud), L(A.Rain, C.Rain), L(A.Fog, C.Fog), L(A.Sand, C.Sand), L(A.Wet, C.Wet), L(A.Wind, C.Wind), L(A.Lightning, C.Lightning)};
}
/** How far a player can be made out, cm. Never below 250 m, so no weather decides a fight. Low settings may not go above it. */
constexpr double MinVisibility = 25000;
inline double Visibility(const FWeather& W) { return std::max(MinVisibility, 200000 * std::pow(0.12, static_cast<double>(std::max(W.Fog, W.Sand)))); }
/** Height fog density that leaves 5 percent contrast at that distance. */
inline double FogDensity(double VisibilityCm) { return 3.0 / std::max(1.0, VisibilityCm) * 1000; }
/** 0 to 1 flash. Same strike for everybody. */
inline double LightningFlash(uint32_t Seed, double Time, float Amount)
{
	if (Amount < .5f || Time < 0) return 0; const double Slot = 7; const uint32_t N = static_cast<uint32_t>(Time / Slot); if (SkyUnit(Seed, 50000 + N) > .45) return 0;
	const double At = SkyUnit(Seed, 70000 + N) * (Slot - .4), T = Time - N * Slot - At; return T < 0 || T > .35 ? 0 : (1 - T / .35) * (T > .08 && T < .14 ? .2 : 1);
}
}
