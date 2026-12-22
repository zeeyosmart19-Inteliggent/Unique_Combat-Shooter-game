// UNIQUE COMBAT - Engine-free movement rules, run identically by the predicting client and the server. Units: cm, seconds.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
namespace UCRules {
struct FGroundTuning { float Walk = 450, Sprint = 750, Crouch = 250, Backward = 0.75f, Strafe = 0.9f, SprintMaxAngleDeg = 50, RecoveryScale = 0.7f; };
/** FwdDot: cosine of the angle between input and facing. */
inline bool IsSprintAngle(const FGroundTuning& T, float FwdDot) { return FwdDot >= std::cos(T.SprintMaxAngleDeg * 0.017453293f) - 1e-5f; }
inline float GroundSpeed(const FGroundTuning& T, bool bCrouched, bool bSprinting, bool bHasInput, float FwdDot, bool bRecovering)
{
	float S = bCrouched ? T.Crouch : bSprinting ? T.Sprint : T.Walk;
	if (bHasInput) S *= FwdDot < -0.5f ? T.Backward : std::fabs(FwdDot) < 0.5f ? T.Strafe : 1.f;
	return bRecovering ? S * T.RecoveryScale : S;
}

struct FSlideTuning { float MinSpeed = 600, ExitSpeed = 300, MaxSpeed = 1000, Boost = 1.15f, Friction = 1.4f, Slope = 1.f, Steering = 250, MaxDuration = 1.1f, Cooldown = 0.6f; };
struct FSlideState { bool bSliding = false, bConsumed = false; float Elapsed = 0, Cooldown = 0; };
enum class ESlideEvent : uint8_t { None, Entered, Exited };
inline void EndSlide(FSlideState& S, const FSlideTuning& T) { S.bSliding = false; S.Cooldown = T.Cooldown; }
/** One step. bWants is the held request; every slide needs a new press. */
inline ESlideEvent StepSlide(FSlideState& S, const FSlideTuning& T, bool bWants, bool bGrounded, float Speed, float Dt)
{
	S.Cooldown = std::max(0.f, S.Cooldown - Dt);
	if (!bWants) S.bConsumed = false;
	if (S.bSliding)
	{
		S.Elapsed += Dt;
		if (bWants && bGrounded && S.Elapsed < T.MaxDuration && Speed >= T.ExitSpeed) return ESlideEvent::None;
		EndSlide(S, T); return ESlideEvent::Exited;
	}
	if (!bWants || S.bConsumed || S.Cooldown > 0 || !bGrounded || Speed < T.MinSpeed) return ESlideEvent::None;
	S.bSliding = S.bConsumed = true; S.Elapsed = 0; return ESlideEvent::Entered;
}
struct FVel2 { double X = 0, Y = 0; double Size() const { return std::hypot(X, Y); } };
inline FVel2 Clamp2(FVel2 V, double Max) { const double L = V.Size(); if (L > Max && L > 0) { V.X *= Max / L; V.Y *= Max / L; } return V; }
inline FVel2 SlideEntry(FVel2 V, const FSlideTuning& T) { V.X *= T.Boost; V.Y *= T.Boost; return Clamp2(V, T.MaxSpeed); }
/** Downhill: horizontal part of gravity along the floor (cm/s2). Steer: unit input or zero. Never exceeds MaxSpeed. */
inline FVel2 SlideStep(FVel2 V, const FSlideTuning& T, FVel2 Downhill, FVel2 Steer, float Dt)
{
	V.X += Downhill.X * T.Slope * Dt; V.Y += Downhill.Y * T.Slope * Dt;
	const double Keep = 1.0 - std::min(1.f, T.Friction * Dt); V.X *= Keep; V.Y *= Keep;
	V.X += Steer.X * T.Steering * Dt; V.Y += Steer.Y * T.Steering * Dt;
	return Clamp2(V, T.MaxSpeed);
}

struct FFallTuning { float Start = 1100, Mid = 2100, MidDamage = 40, Lethal = 3000, LethalDamage = 1000, SoftMax = 900, HardMax = 1100; };
inline float FallDamage(const FFallTuning& T, float Speed)
{
	if (!(Speed > T.Start)) return 0;
	if (Speed >= T.Lethal) return T.LethalDamage;
	if (Speed < T.Mid) return T.MidDamage * (Speed - T.Start) / std::max(1.f, T.Mid - T.Start);
	return T.MidDamage + (100 - T.MidDamage) * (Speed - T.Mid) / std::max(1.f, T.Lethal - T.Mid);
}
enum class ELanding : uint8_t { Soft, Hard, Heavy };
inline ELanding ClassifyLanding(const FFallTuning& T, float Speed) { return Speed <= T.SoftMax ? ELanding::Soft : Speed <= T.HardMax ? ELanding::Hard : ELanding::Heavy; }
inline float ImpactSpeed(float HeightCm, float Gravity, float Terminal) { return std::min(Terminal, std::sqrt(2.f * std::max(0.f, HeightCm) * Gravity)); }

/** Everything that must match between client and server beyond position and velocity. Sent with every correction. */
struct FMoveState { FSlideState Slide; float AirTime = 0, Recovery = 0; bool bJumped = false, bDeployHeld = false; float GlideHeading = 0, GlideBank = 0; };
inline bool InCoyoteTime(const FMoveState& S, bool bFalling, float CoyoteTime) { return bFalling && !S.bJumped && S.AirTime <= CoyoteTime; }

/** Server: the highest ground speed ever accepted, with 5% room for rounding. */
inline double SpeedLimit(const FGroundTuning& G, const FSlideTuning& S, bool bSliding) { return (bSliding ? S.MaxSpeed : std::max<double>(G.Sprint, S.MaxSpeed)) * 1.05; }

/** Firing, aiming or reloading stops sprinting. The owner stops at once; the server waits Grace before forcing it, so honest clients are never corrected. */
struct FSprintBlock
{
	double Until = -1, EnforceFrom = -1;
	void Block(double Now, double Seconds, double Grace) { if (Now > Until) EnforceFrom = Now + Grace; Until = std::max(Until, Now + Seconds); }
	bool IsBlocked(double Now) const { return Now < Until; }
	bool IsEnforced(double Now) const { return Now < Until && Now >= EnforceFrom; }
};

/** What other players need to animate a character, in one byte: sprint, slide, input yes or no, input direction in 32 steps. */
struct FMoveBits { bool bSprint = false, bSlide = false, bInput = false; float Yaw = 0; };
inline uint8_t PackMoveBits(const FMoveBits& M)
{
	const int Step = static_cast<int>(std::lround((std::fmod(M.Yaw, 360.f) + 360.f) / 11.25f)) & 31;
	return static_cast<uint8_t>((M.bSprint ? 1 : 0) | (M.bSlide ? 2 : 0) | (M.bInput ? 4 | Step << 3 : 0));
}
inline FMoveBits UnpackMoveBits(uint8_t B) { return {(B & 1) != 0, (B & 2) != 0, (B & 4) != 0, (B >> 3) * 11.25f}; }
}
