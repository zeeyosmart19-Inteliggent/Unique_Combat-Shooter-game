// UNIQUE COMBAT - Engine-free rules for falling from the sky, gliding, ledges, ladders and water. Same code on client and server.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>
#include "Rules/Camera.h"
#include "Rules/Movement.h"
namespace UCRules {
inline double StepTo(double Cur, double Goal, double Max) { return Cur + std::clamp(Goal - Cur, -Max, Max); }
inline double WrapDeg(double A) { A = std::fmod(A + 180, 360); return (A < 0 ? A + 360 : A) - 180; }
inline FVel2 Approach(const FVel2& Cur, const FVel2& Goal, double Max) { const double X = Goal.X - Cur.X, Y = Goal.Y - Cur.Y, L = std::hypot(X, Y); return L <= Max || L < 1e-9 ? Goal : FVel2{Cur.X + X / L * Max, Cur.Y + Y / L * Max}; }

// ---- Freefall and glide
struct FAirTuning
{
	float FlareFall = 3200, DiveFall = 5500, FlareForward = 2222, DiveForward = 900, DivePitch = 60, FallAccel = 2500, SideAccel = 1800, IdleForward = 0.5f;
	float GlideForward = 900, GlideFall = 650, GlideTurnDeg = 95, GlideBankDeg = 35, GlideFallAccel = 1800, GlideSideAccel = 900, FlareGlideFall = 300, FlareGlideForward = 550;
	float AutoDeploy = 12000, MinDeploy = 600, MinCut = 15000, MaxHeight = 60000;
};
inline FVec3 FreefallVelocity(const FAirTuning& T, const FVec3& V, double PitchDeg, double YawDeg, FVel2 Input, double Dt)
{
	const double A = std::clamp(-PitchDeg / std::max(1.f, T.DivePitch), 0.0, 1.0), Fall = T.FlareFall + (T.DiveFall - T.FlareFall) * A, Fwd = T.FlareForward + (T.DiveForward - T.FlareForward) * A;
	const double L = Input.Size(), Y = YawDeg * DegToRad;
	const FVel2 Goal = L < 0.01 ? FVel2{std::cos(Y) * Fwd * T.IdleForward, std::sin(Y) * Fwd * T.IdleForward} : FVel2{Input.X / L * Fwd, Input.Y / L * Fwd};
	const FVel2 S = Approach({V.X, V.Y}, Goal, T.SideAccel * Dt);
	return {S.X, S.Y, StepTo(V.Z, -Fall, T.FallAccel * Dt)};
}
/** The glider flies where its nose points and the nose turns toward the view. Back: -1 to 1, pulling back flares (slower and flatter). */
struct FGlideStep { FVec3 Velocity; double Heading = 0, Bank = 0; };
inline FGlideStep GlideVelocity(const FAirTuning& T, const FVec3& V, double Heading, double ViewYaw, double Forward, double Right, double Dt)
{
	const double Err = std::clamp(WrapDeg(ViewYaw - Heading) / 30.0 + std::clamp(Right, -1.0, 1.0), -1.0, 1.0);   // bank left or right, or follow the view
	FGlideStep O; O.Heading = WrapDeg(Heading + Err * T.GlideTurnDeg * Dt); O.Bank = Err * T.GlideBankDeg;
	const double Flare = std::clamp(-Forward, 0.0, 1.0), Fwd = T.GlideForward + (T.FlareGlideForward - T.GlideForward) * Flare, Fall = T.GlideFall + (T.FlareGlideFall - T.GlideFall) * Flare, Y = O.Heading * DegToRad;
	const FVel2 S = Approach({V.X, V.Y}, {std::cos(Y) * Fwd, std::sin(Y) * Fwd}, T.GlideSideAccel * Dt);
	O.Velocity = {S.X, S.Y, StepTo(V.Z, -Fall, T.GlideFallAccel * Dt)}; return O;
}
enum class EAir : uint8_t { Freefall, Glide };
/** A new press opens the glider, or cuts it while still high. Below AutoDeploy it opens by itself and cannot be cut. */
inline EAir NextAir(const FAirTuning& T, EAir Now, bool bPressed, double Height)
{
	if (Now == EAir::Freefall) return Height <= T.AutoDeploy || (bPressed && Height >= T.MinDeploy) ? EAir::Glide : EAir::Freefall;
	return bPressed && Height >= T.MinCut ? EAir::Freefall : EAir::Glide;
}
/** Server: fastest speeds ever accepted in the air, with 5% room. */
inline bool IsAirSpeedLegal(const FAirTuning& T, EAir Mode, const FVec3& V)
{
	const double Side = std::hypot(V.X, V.Y), MaxSide = Mode == EAir::Freefall ? std::max(T.FlareForward, T.DiveForward) : std::max<float>(T.GlideForward, T.FlareForward);
	return std::isfinite(Side + V.Z) && Side <= MaxSide * 1.05 + 1 && V.Z >= -T.DiveFall * 1.05 && V.Z <= 1000;
}

// ---- Ledges
struct FLedgeTuning { float Min = 50, Max = 220, VaultMax = 120, VaultThickness = 70, MaxTilt = 0.3f, MinFloor = 0.7f; };
/** What the traces found. Height: top above the feet. WallZ / TopZ: vertical part of the surface normals. */
struct FLedgeProbe { bool bWall = false, bTop = false, bUpClear = false, bForwardClear = false, bStandClear = false, bNoClimb = false, bFarClear = false; float Height = 0, WallZ = 0, TopZ = 1, Thickness = 1000; };
enum class ELedge : uint8_t { None, Vault, VaultOver, Mantle };
/** bAirborne: mantles need a jump first, so a ground jump near a tall wall stays a jump. bRunning: vaults need movement toward the obstacle. */
inline ELedge PickLedge(const FLedgeTuning& T, const FLedgeProbe& P, bool bAirborne, bool bRunning)
{
	if (!P.bWall || !P.bTop || std::fabs(P.WallZ) > T.MaxTilt || P.TopZ < T.MinFloor) return ELedge::None;
	if (!(P.Height >= T.Min && P.Height <= T.Max)) return ELedge::None;
	if (!P.bUpClear || !P.bForwardClear) return ELedge::None;   // the body must really fit along the way: no slipping through thin walls
	if (P.Height < T.VaultMax && bRunning) { if (P.Thickness <= T.VaultThickness && P.bFarClear) return ELedge::VaultOver; if (P.bStandClear) return ELedge::Vault; }
	if (!bAirborne || P.bNoClimb || !P.bStandClear) return ELedge::None;
	return ELedge::Mantle;
}
inline float LedgeSeconds(ELedge K, float Height) { return K == ELedge::Mantle ? 0.35f + 0.25f * std::clamp(Height / 220.f, 0.f, 1.f) : K == ELedge::VaultOver ? 0.32f : 0.28f; }
/** Up first, then forward. Both parts stay inside the space the traces checked. */
inline FVec3 LedgePath(const FVec3& A, const FVec3& B, double Elapsed, double Seconds)
{
	const double T = std::clamp(Elapsed / std::max(0.05, Seconds), 0.0, 1.0), Up = SmoothStep01(T / 0.55), Fwd = SmoothStep01((T - 0.5) / 0.5);
	return {A.X + (B.X - A.X) * Fwd, A.Y + (B.Y - A.Y) * Fwd, A.Z + (B.Z - A.Z) * Up};
}

// ---- Ladders
struct FLadder { float Length = 600, Speed = 250; };
enum class ELadderExit : uint8_t { None, Top, Bottom, Jump };
inline ELadderExit StepLadder(const FLadder& L, float& Along, float Input, bool bJump, float Dt)
{
	if (bJump) return ELadderExit::Jump;
	Along += std::clamp(Input, -1.f, 1.f) * L.Speed * Dt;
	if (Along >= L.Length) { Along = L.Length; return ELadderExit::Top; }
	if (Along <= 0) { Along = 0; return Input < 0 ? ELadderExit::Bottom : ELadderExit::None; }
	return ELadderExit::None;
}

// ---- Water
enum class EWater : uint8_t { Dry, Wading, Surface, Under };
struct FWaterTuning { float Knee = 45, Waist = 90, SwimIn = 130, SwimOut = 110, Speed = 350, Fast = 550, UnderScale = 0.85f, Accel = 1200, Drag = 2.2f, Float = 900, RideDepth = 125; };
/** Feet depth. Entering and leaving the swim use different depths, so a shoreline never flickers. Head: 170 cm above the feet. */
inline EWater WaterState(const FWaterTuning& T, double FeetDepth, bool bSwimming) { if (FeetDepth <= 5) return EWater::Dry; if (FeetDepth < (bSwimming ? T.SwimOut : T.SwimIn)) return EWater::Wading; return FeetDepth > 190 ? EWater::Under : EWater::Surface; }
inline float WadeScale(const FWaterTuning& T, double Depth) { return Depth <= 5 ? 1.f : Depth < T.Knee ? 0.9f : Depth < T.Waist ? 0.75f : 0.6f; }
/** Input: wanted direction, length 0-1. At the surface the body floats unless the player dives. The current pushes the goal speed, so it is felt but can be outswum. */
inline FVec3 SwimVelocity(const FWaterTuning& T, const FVec3& V, FVec3 Input, bool bFast, double FeetDepth, const FVec3& Flow, double Dt)
{
	const double L = Length(Input); if (L > 1) Input = Input * (1 / L);
	const bool bUnder = FeetDepth > 190; const double S = (bFast ? T.Fast : T.Speed) * (bUnder ? T.UnderScale : 1.f);
	FVec3 Goal = Input * S + Flow;
	if (!bUnder && Input.Z > -0.35) Goal.Z = std::clamp((FeetDepth - T.RideDepth) * 4.0, -200.0, 200.0);   // rides at the surface
	else if (bUnder && std::fabs(Input.Z) < 0.1) Goal.Z += 40;   // slow natural lift
	const FVec3 D = Goal - V; const double M = T.Accel * Dt, DL = Length(D);
	return DL <= M ? Goal : V + D * (M / DL);
}
/** 0 to 1, for splash size and sound. */
inline float SplashStrength(float ImpactSpeed) { return std::clamp((ImpactSpeed - 150.f) / 1500.f, 0.f, 1.f); }

struct FWaterHit { bool bInside = false; double Surface = 0; FVec3 Flow; };
/** Lakes and the sea are circles or everything; rivers are lines of points with width and speed. Plain data, so the server never trusts a client about water. */
struct FRiverPoint { double X, Y, Surface, Width; };
struct FRiver { std::vector<FRiverPoint> Points; double FlowSpeed = 180; };
/** Air below the water table: tunnels and cellars. */
struct FDryZone { double X, Y, HalfX, HalfY, Top; };
struct FLake { double X, Y, RadiusX, RadiusY, Surface; };
struct FWaterMap
{
	double SeaLevel = 0; std::vector<FLake> Lakes; std::vector<FRiver> Rivers; std::vector<FDryZone> Dry;
	FWaterHit Query(double X, double Y, double Z = 0) const
	{
		for (const FDryZone& D : Dry) if (Z < D.Top && std::fabs(X - D.X) <= D.HalfX && std::fabs(Y - D.Y) <= D.HalfY) return {};
		for (const FLake& L : Lakes) { const double A = (X - L.X) / L.RadiusX, B = (Y - L.Y) / L.RadiusY; if (A * A + B * B <= 1) return {true, L.Surface, {}}; }
		FWaterHit Best{true, SeaLevel, {}}; double BestD = 1;
		for (const FRiver& R : Rivers) for (std::size_t i = 1; i < R.Points.size(); ++i)
		{
			const FRiverPoint &A = R.Points[i - 1], &B = R.Points[i]; const double DX = B.X - A.X, DY = B.Y - A.Y, LL = std::max(1.0, DX * DX + DY * DY);
			const double T = std::clamp(((X - A.X) * DX + (Y - A.Y) * DY) / LL, 0.0, 1.0), W = (A.Width + (B.Width - A.Width) * T) / 2, D = std::hypot(X - A.X - DX * T, Y - A.Y - DY * T) / W;
			if (D >= BestD) continue;
			const double S = A.Surface + (B.Surface - A.Surface) * T; if (S < SeaLevel) continue;
			const double Len = std::sqrt(LL), F = R.FlowSpeed * (1 - D * D);   // fastest in the middle
			BestD = D; Best = {true, S, {DX / Len * F, DY / Len * F, 0}};
		}
		return Best;
	}
};
}
