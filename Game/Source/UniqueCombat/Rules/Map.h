// UNIQUE COMBAT - Phase 06. Map drawing maths, compass and team markers. Engine-free.
#pragma once
#include <algorithm>
#include <cmath>
#include <vector>
#include "Rules/WorldTable.h"
namespace UCRules {
struct FPoint2 { double X = 0, Y = 0; };
/** A square window on the world. Yaw 0: north (-Y) is up. */
struct FMapView
{
	double X = 0, Y = 0, Width = WorldWidth, Yaw = 0;
	/** 0..1 inside the window, (0.5, 0.5) in the middle. */
	FPoint2 ToMap(double WX, double WY) const { const double A = -Yaw * 0.017453292519943295, DX = (WX - X) / Width, DY = (WY - Y) / Width, C = std::cos(A), S = std::sin(A); return {.5 + DX * C - DY * S, .5 + DX * S + DY * C}; }
	FPoint2 ToWorld(double MX, double MY) const { const double A = Yaw * 0.017453292519943295, DX = (MX - .5) * Width, DY = (MY - .5) * Width, C = std::cos(A), S = std::sin(A); return {X + DX * C - DY * S, Y + DX * S + DY * C}; }
	void Clamp() { Width = std::clamp(Width, WorldWidth / 8, WorldWidth); const double M = (WorldWidth - Width) / 2; X = std::clamp(X, -M, M); Y = std::clamp(Y, -M, M); }
	/** Zoom that keeps the point under the cursor in place. */
	void Zoom(double Factor, double MX, double MY) { const FPoint2 Was = ToWorld(MX, MY); Width = std::clamp(Width * Factor, WorldWidth / 8, WorldWidth); const FPoint2 Now = ToWorld(MX, MY); X += Was.X - Now.X; Y += Was.Y - Now.Y; Clamp(); }
};
/** World yaw (0 = +X = east) to compass degrees (0 = north, 90 = east). */
inline double Compass(double WorldYaw) { const double D = WorldYaw + 90; return D - 360 * std::floor(D / 360); }
/** Signed way to turn from one bearing to another, -180 to 180. */
inline double TurnTo(double From, double To) { const double D = To - From + 180; return D - 360 * std::floor(D / 360) - 180; }
enum class EMarker : unsigned char { Go, Danger, Loot, Count };
inline bool IsMarkerValid(double X, double Y, int Kind) { return std::isfinite(X) && std::isfinite(Y) && std::fabs(X) <= WorldWidth / 2 && std::fabs(Y) <= WorldWidth / 2 && Kind >= 0 && Kind < static_cast<int>(EMarker::Count); }
inline double MarkerSeconds(EMarker K) { return K == EMarker::Go ? 180 : 20; }
struct FMarker { int Player; double X, Y, Until; EMarker Kind; };
/** Each player has one marker of every kind, so a list for a team of four can never pass twelve. */
struct FMarkers
{
	std::vector<FMarker> List;
	void Set(const FMarker& M, double Now) { Expire(Now); for (FMarker& O : List) if (O.Player == M.Player && O.Kind == M.Kind) { O = M; return; } List.push_back(M); }
	void Expire(double Now) { List.erase(std::remove_if(List.begin(), List.end(), [Now](const FMarker& M) { return M.Until <= Now; }), List.end()); }
	void Clear(int Player) { List.erase(std::remove_if(List.begin(), List.end(), [Player](const FMarker& M) { return M.Player == Player; }), List.end()); }
};
}
