// UNIQUE COMBAT - Phases 22, 24. Engine-free RPC rate limiting, request validation and touch input.
#pragma once
#include <algorithm>
#include <cmath>
namespace UCRules {
/** Token bucket per player per RPC type. The server drops requests when empty. */
struct FTokenBucket
{
	double Capacity, PerSecond, Tokens, Last = 0;
	FTokenBucket(double InCapacity = 10, double InPerSecond = 10) : Capacity(InCapacity), PerSecond(InPerSecond), Tokens(InCapacity) {}
	bool Take(double Now, double Cost = 1) { Tokens = std::min(Capacity, Tokens + std::max(0.0, Now - Last) * PerSecond); Last = std::max(Last, Now); if (Tokens < Cost) return false; Tokens -= Cost; return true; }
};
/** Rejects NaN, non-unit directions and shot origins too far from the server's own muzzle position. */
inline bool IsShotPlausible(double OriginErrorCm, double DX, double DY, double DZ, double MaxErrorCm = 150)
{
	const double L = DX * DX + DY * DY + DZ * DZ;
	return std::isfinite(OriginErrorCm) && std::isfinite(L) && OriginErrorCm >= 0 && OriginErrorCm <= MaxErrorCm && std::fabs(L - 1.0) < 0.02;
}
struct FStick { float X = 0, Y = 0; };
/** Virtual stick: radial dead zone, then rescaled so output starts at zero and never exceeds length 1. */
inline FStick TouchStick(float Dx, float Dy, float RadiusPx, float DeadZone = 0.12f)
{
	const float L = std::hypot(Dx, Dy) / std::max(1.f, RadiusPx);
	if (!std::isfinite(L) || L <= DeadZone) return {};
	const float M = std::min(1.f, (L - DeadZone) / (1.f - DeadZone)), Inv = 1.f / std::hypot(Dx, Dy);
	return {Dx * Inv * M, Dy * Inv * M};
}
/** Touch/gamepad look slowdown near a target; never moves the camera by itself. Returns a multiplier. */
inline float AimSlowdown(float AngleDeg, float ConeDeg, float MinScale) { if (ConeDeg <= 0 || AngleDeg >= ConeDeg) return 1.f; const float T = std::max(0.f, AngleDeg) / ConeDeg; return MinScale + (1.f - MinScale) * T; }
}
