// UNIQUE COMBAT - Engine-free spectator and killcam rules.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>
#include "Rules/LagComp.h"
namespace UCRules {
enum class ESpectate : uint8_t { Follow, FirstPerson, Overhead, Free, Count };
/** Free flight shows everything on the map, so it needs the server's permission. */
inline ESpectate NextSpectate(ESpectate Now, int Way, bool bFreeAllowed)
{
	const int N = bFreeAllowed ? 4 : 3, I = std::min(static_cast<int>(Now), N - 1);
	return static_cast<ESpectate>(((I + (Way < 0 ? -1 : 1)) % N + N) % N);
}
/** While a teammate lives, watch teammates only: no scouting for them. Solo players and wiped-out teams may watch anyone. */
struct FWatchable { int32_t Player = 0, Team = -1; bool bAlive = false; };
inline std::vector<int32_t> WatchList(const std::vector<FWatchable>& All, int32_t Me, int32_t MyTeam)
{
	std::vector<int32_t> Team, Any;
	for (const FWatchable& P : All) if (P.bAlive && P.Player != Me) { Any.push_back(P.Player); if (MyTeam >= 0 && P.Team == MyTeam) Team.push_back(P.Player); }
	return Team.empty() ? Any : Team;
}
/** Next in the list. If Current is gone, prefer Killer, then the first. 0 = nobody. */
inline int32_t NextWatched(const std::vector<int32_t>& L, int32_t Current, int Way, int32_t Killer)
{
	if (L.empty()) return 0;
	const auto It = std::find(L.begin(), L.end(), Current);
	if (It == L.end()) return std::find(L.begin(), L.end(), Killer) != L.end() ? Killer : L.front();
	const int N = static_cast<int>(L.size()), I = static_cast<int>(It - L.begin());
	return Way == 0 ? Current : L[((I + (Way < 0 ? -1 : 1)) % N + N) % N];
}
/** The last seconds of one player's view, at a low rate. */
struct FViewFrame { float Age = 0; FVec3 Eye; float Yaw = 0, Pitch = 0; };
class FViewRecorder
{
public:
	static constexpr double Seconds = 5, Step = 0.1;
	void Add(double Now, const FVec3& Eye, float Yaw, float Pitch) { if (!Buf.empty() && Now - Buf.back().T < Step * 0.95) return; Buf.push_back({Now, Eye, Yaw, Pitch}); while (Buf.front().T < Now - Seconds) Buf.erase(Buf.begin()); }
	std::vector<FViewFrame> Take(double Now) const { std::vector<FViewFrame> O; for (const S& F : Buf) if (F.T >= Now - Seconds) O.push_back({static_cast<float>(Now - F.T), F.Eye, F.Yaw, F.Pitch}); return O; }
private:
	struct S { double T; FVec3 Eye; float Yaw, Pitch; }; std::vector<S> Buf;
};
/** Frames are oldest first (largest age). */
inline FViewFrame PlayView(const std::vector<FViewFrame>& F, double Elapsed)
{
	if (F.empty()) return {}; const double Age = F.front().Age - Elapsed;
	for (std::size_t i = 1; i < F.size(); ++i) if (Age >= F[i].Age)
	{
		const FViewFrame &A = F[i - 1], &B = F[i]; const float T = static_cast<float>(std::clamp((A.Age - Age) / std::max(1e-6f, A.Age - B.Age), 0.0, 1.0));
		const float DY = std::remainder(B.Yaw - A.Yaw, 360.f);
		return {static_cast<float>(Age), {A.Eye.X + (B.Eye.X - A.Eye.X) * T, A.Eye.Y + (B.Eye.Y - A.Eye.Y) * T, A.Eye.Z + (B.Eye.Z - A.Eye.Z) * T}, A.Yaw + DY * T, A.Pitch + (B.Pitch - A.Pitch) * T};
	}
	return F.back();
}
}
