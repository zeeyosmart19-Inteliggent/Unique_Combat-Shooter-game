// UNIQUE COMBAT - Engine-free camera and aiming rules. Units: cm, degrees, seconds. X forward, Y right, Z up.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include "Rules/VecMath.h"
namespace UCRules {
constexpr double DegToRad = 0.017453292519943295;
inline double SmoothStep01(double T) { T = std::clamp(T, 0.0, 1.0); return T * T * (3 - 2 * T); }

// ---- Pose
enum class ECamPose : uint8_t { Hip, Ads, Crouch, Sprint, Slide, Swim, Freefall, Glide, Count };
struct FCamState { bool bAiming = false, bCrouched = false, bSprinting = false, bSliding = false, bSwimming = false, bFreefall = false, bGlide = false; };
inline ECamPose PickPose(const FCamState& S) { return S.bFreefall ? ECamPose::Freefall : S.bGlide ? ECamPose::Glide : S.bSwimming ? ECamPose::Swim : S.bAiming ? ECamPose::Ads : S.bSliding ? ECamPose::Slide : S.bCrouched ? ECamPose::Crouch : S.bSprinting ? ECamPose::Sprint : ECamPose::Hip; }

constexpr float MinFov = 80, MaxFov = 110;
inline float ClampFov(float F) { return std::isfinite(F) ? std::clamp(F, MinFov, MaxFov) : 90.f; }
/** Horizontal field of view of a sight with this magnification. 1 = no zoom. Image size, not angle, scales exactly. */
inline double ScopeFov(double BaseFov, double Zoom) { return 2 * std::atan(std::tan(BaseFov * DegToRad / 2) / std::max(1.0, Zoom)) / DegToRad; }
/** Look speed that makes a target cross the screen equally fast at any zoom. */
inline double ZoomSensitivity(double BaseFov, double Fov) { return std::tan(Fov * DegToRad / 2) / std::tan(BaseFov * DegToRad / 2); }
/** Linear 0-1 aim progress. The picture eases it; the server uses the plain value for spread and speed. */
inline float StepAds(float Alpha, bool bAiming, float Seconds, float Dt) { const float D = Dt / std::clamp(Seconds, 0.05f, 1.f); return std::clamp(Alpha + (bAiming ? D : -D), 0.f, 1.f); }

// ---- Collision
/** Hard: distance at which a thin probe hits, the camera never goes past it. Soft: the same for a wide probe, so the arm starts shortening before a wall is reached. */
inline float StepArm(float Current, float Desired, float Hard, float Soft, float Dt)
{
	const float Goal = std::max(0.f, std::min({Desired, Hard, Soft}));
	const float Rate = Goal < Current ? 14.f : 5.f;   // in quickly, out slowly, so pillars do not make the picture pump
	const float Next = Current + (Goal - Current) * (1.f - std::exp(-Rate * Dt));
	return std::clamp(Next, 0.f, std::max(0.f, Hard));
}
/** Keeps the chosen side, borrows the other one while a wall blocks it. */
struct FShoulder
{
	float Preferred = 1, Shown = 1, Blocked = 0, Clear = 0;
	/** Room: 0-1, how far the camera can move sideways. */
	float Step(float RoomPreferred, float RoomOther, float Dt)
	{
		const bool bBlocked = RoomPreferred < 0.45f && RoomOther > RoomPreferred + 0.35f;
		Blocked = bBlocked ? Blocked + Dt : 0; Clear = RoomPreferred > 0.8f ? Clear + Dt : 0;
		if (Blocked > 0.15f) Shown = -Preferred;
		if (Clear > 0.35f) Shown = Preferred;
		return Shown;
	}
	void Choose(float Side) { Preferred = Shown = Side < 0 ? -1.f : 1.f; Blocked = Clear = 0; }
};

// ---- Feel
/** Energy fades out; the visible movement is its square, so small hits stay small. */
struct FShake
{
	float Trauma = 0; double Time = 0;
	void Add(float T) { if (std::isfinite(T)) Trauma = std::clamp(Trauma + T, 0.f, 1.f); }
	/** Degrees of pitch, yaw and roll. Scale is the player's setting, 0 to 1. */
	FVec3 Step(float Dt, float Scale)
	{
		Time += Dt; Trauma = std::max(0.f, Trauma - 1.6f * Dt);
		const double A = Trauma * Trauma * std::clamp(Scale, 0.f, 1.f), T = Time;
		return {A * 2.2 * std::sin(T * 47 + 1.3) * std::cos(T * 19), A * 2.2 * std::sin(T * 41 + 4.1) * std::cos(T * 23), A * 3.0 * std::sin(T * 37 + 2.2)};
	}
};
inline float ExplosionTrauma(float Distance, float Radius, float Strength) { const float A = 1.f - Distance / std::max(1.f, Radius * 3.f); return A <= 0 ? 0 : Strength * A * A; }
inline float DamageTrauma(float Damage) { return Damage <= 0 ? 0 : std::clamp(Damage / 120.f, 0.08f, 0.6f); }
/** Dark screen edges below 35 health, with a slow pulse. */
inline float LowHealthVignette(float Health, double Time) { if (Health <= 0 || Health >= 35) return 0; const float A = 1 - Health / 35; return A * (0.75f + 0.25f * static_cast<float>(std::sin(Time * 5))); }

// ---- Aim
/** Where the weapon must point so a shot from Muzzle lands where the crosshair is. HitDistance is along the view. The minimum stops the weapon from crossing its eyes at a wall. */
inline FVec3 Converge(const FVec3& Cam, const FVec3& View, const FVec3& Muzzle, double HitDistance, double MinDistance = 150)
{
	const double Ahead = Dot(Muzzle - Cam, View);   // the camera sits behind the character
	return Normal(Cam + View * std::max(HitDistance, Ahead + MinDistance) - Muzzle);
}
/** Slow figure of eight for sniper sights, the same for everyone with the same seed. It turns the view itself, so a shot always goes where the cross is. */
struct FSway { double X = 0, Y = 0; };
inline FSway ScopeSway(uint32_t Seed, double Time, double Amount) { const double P = (Seed % 1000) * 0.00628; return {Amount * (std::sin(Time * 1.1 + P) + 0.35 * std::sin(Time * 2.7 + P * 3)), Amount * (0.6 * std::sin(Time * 2.2 + P) + 0.25 * std::cos(Time * 3.1 + P))}; }

struct FAssistTuning { double ConeDeg = 4, MinSlow = 0.55, PullPerSecond = 9, MaxPullDeg = 0.35, MaxDistance = 8000; };
struct FAssist { double Scale = 1, Yaw = 0, Pitch = 0; };
/** Sticks and touch only. Yaw/Pitch error: from crosshair to target. The pull needs stick input, is limited per second and per frame, and cannot overshoot. */
inline FAssist AimAssist(const FAssistTuning& T, double YawErr, double PitchErr, double Distance, bool bVisible, double StickLength, double Dt)
{
	FAssist A; const double E = std::hypot(YawErr, PitchErr);
	if (!bVisible || !std::isfinite(E) || E >= T.ConeDeg || Distance > T.MaxDistance || Distance < 0) return A;
	const double In = 1 - E / T.ConeDeg; A.Scale = 1 - (1 - T.MinSlow) * In;
	if (StickLength < 0.05 || E < 1e-6) return A;
	const double Move = std::min({T.PullPerSecond * In * std::min(1.0, StickLength) * Dt, T.MaxPullDeg, E});
	A.Yaw = YawErr / E * Move; A.Pitch = PitchErr / E * Move; return A;
}
}
