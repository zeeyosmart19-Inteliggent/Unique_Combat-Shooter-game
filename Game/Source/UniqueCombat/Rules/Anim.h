// UNIQUE COMBAT - Engine-free animation logic: locomotion states, foot planting, spine aim, action priority, hit direction, ragdoll budget.
// AUTHORITY ROLE: presentation only. Nothing here may decide movement, hits or timing on the server.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <deque>
namespace UCRules {
inline float WrapDeg(float A) { if (!std::isfinite(A)) return 0; A = std::fmod(A + 180.f, 360.f); return A < 0 ? A + 180.f : A - 180.f; }
inline float StepTo(float V, float Goal, float Max) { return V < Goal ? std::min(Goal, V + Max) : std::max(Goal, V - Max); }

// ---- Locomotion ----
/** What the movement component is doing. */
enum class EAnimMode : uint8_t { Ground, Crouch, Slide, Air, Swim, Climb, Mantle, Parachute, Glide, Knocked };
/** States of ABP_UC_Character. Same order as EUCLocoState. */
enum class ELoco : uint8_t { Idle, TurnInPlace, Start, Move, Stop, Pivot, Crouch, Slide, JumpRise, Fall, LandSoft, LandHard, LandHeavy, Swim, Climb, Mantle, Parachute, Glide, Knocked, Count };
struct FAnimInput
{
	EAnimMode Mode = EAnimMode::Ground;
	float VelX = 0, VelY = 0, VelZ = 0;       // character space, cm/s, X forward
	float AccX = 0, AccY = 0;                 // input direction, length 0..1
	float ActorYaw = 0, SlopeDeg = 0;         // slope along the facing, + is uphill
	bool bSprinting = false;
	uint8_t LandCount = 0, LandKind = 0;      // counter changes on every landing; 0 soft, 1 hard, 2 heavy
};
struct FAnimTuning
{
	float MoveSpeed = 10, StartTime = 0.25f, StopTime = 0.3f, PivotTime = 0.35f, PivotDot = -0.5f, PivotMinSpeed = 250;
	float LandTime[3] = {0.15f, 0.35f, 0.8f};
	float TurnStartDeg = 60, TurnRateDeg = 220, OffsetMaxDeg = 90, OffsetBlendDeg = 360;
	float LeanPerDegSec = 0.06f, LeanMaxDeg = 12, LeanSpeedDeg = 60;
	float WalkAuthored = 450, SprintAuthored = 750, CrouchAuthored = 250, SwimAuthored = 300, StrideMin = 0.6f, StrideMax = 1.25f, RateMin = 0.75f, RateMax = 1.35f;
};
struct FAnimPose
{
	ELoco State = ELoco::Idle;
	float StateTime = 0, Speed = 0, Direction = 0;   // Direction: -180..180, + is right
	uint8_t Sector = 0;                              // 0 F, 1 FR, 2 R, 3 BR, 4 B, 5 BL, 6 L, 7 FL
	float Lean = 0, Slope = 0, RootYawOffset = 0;    // RootYawOffset keeps planted feet still while the body turns
	float Stride = 1, PlayRate = 1;
	bool bFeetPlanted = true;
	// Memory
	float LastYaw = 0; uint8_t LastLand = 0, Landing = 0; bool bPrimed = false;
};
/** Eight directions with a 6 degree overlap, so running near a border does not flicker between two clips. */
inline uint8_t DirectionSector(float Deg, uint8_t Last)
{
	if (std::fabs(WrapDeg(Deg - Last * 45.f)) <= 22.5f + 6.f) return Last;
	return static_cast<uint8_t>(static_cast<int>(std::lround((WrapDeg(Deg) + 360.f) / 45.f)) & 7);
}
/** Splits a speed into stride length and play rate, so feet cover exactly the distance the capsule moves: Stride * Rate * Authored == Speed inside the limits. */
inline void StrideWarp(const FAnimTuning& T, float Speed, float Authored, float& Stride, float& Rate)
{
	const float R = Authored > 1 ? Speed / Authored : 1;
	Stride = std::clamp(R, T.StrideMin, T.StrideMax);
	Rate = std::clamp(R / Stride, T.RateMin, T.RateMax);
}
inline void StepAnim(const FAnimTuning& T, const FAnimInput& In, FAnimPose& P, float Dt)
{
	if (!(Dt > 0) || Dt > 1) Dt = std::isfinite(Dt) && Dt > 1 ? 1.f : 0.f;
	if (!P.bPrimed) { P.bPrimed = true; P.LastYaw = In.ActorYaw; P.LastLand = In.LandCount; }
	const float Turn = WrapDeg(In.ActorYaw - P.LastYaw); P.LastYaw = In.ActorYaw;
	const float Speed = std::hypot(In.VelX, In.VelY);
	const bool bMoving = Speed > T.MoveSpeed, bInput = std::hypot(In.AccX, In.AccY) > 0.1f;
	P.Speed = Speed; P.Slope = std::clamp(In.SlopeDeg, -50.f, 50.f);
	if (bMoving) { P.Direction = std::atan2(In.VelY, In.VelX) * 57.29578f; P.Sector = DirectionSector(P.Direction, P.Sector); }
	const float LeanGoal = Dt > 0 && bMoving ? std::clamp(Turn / Dt * T.LeanPerDegSec * std::min(1.f, Speed / T.SprintAuthored), -T.LeanMaxDeg, T.LeanMaxDeg) : 0.f;
	P.Lean = StepTo(P.Lean, LeanGoal, T.LeanSpeedDeg * Dt);

	const auto Go = [&P](ELoco S) { if (P.State != S) { P.State = S; P.StateTime = 0; } };
	P.StateTime += Dt;
	const bool bLanded = In.LandCount != P.LastLand; P.LastLand = In.LandCount;
	const bool bGround = In.Mode == EAnimMode::Ground || In.Mode == EAnimMode::Crouch;
	const auto IsLanding = [](ELoco S) { return S == ELoco::LandSoft || S == ELoco::LandHard || S == ELoco::LandHeavy; };
	switch (In.Mode)
	{
	case EAnimMode::Slide: Go(ELoco::Slide); break;
	case EAnimMode::Air: Go(In.VelZ > 50 ? ELoco::JumpRise : ELoco::Fall); break;
	case EAnimMode::Swim: Go(ELoco::Swim); break;
	case EAnimMode::Climb: Go(ELoco::Climb); break;
	case EAnimMode::Mantle: Go(ELoco::Mantle); break;
	case EAnimMode::Parachute: Go(ELoco::Parachute); break;
	case EAnimMode::Glide: Go(ELoco::Glide); break;
	case EAnimMode::Knocked: Go(ELoco::Knocked); break;
	default:
		if (bLanded) { P.Landing = std::min<uint8_t>(In.LandKind, 2); Go(static_cast<ELoco>(static_cast<int>(ELoco::LandSoft) + P.Landing)); P.StateTime = 0; break; }
		if (IsLanding(P.State) && P.StateTime < T.LandTime[P.Landing] && !(P.Landing == 0 && bMoving)) break;   // running through a soft landing
		if (In.Mode == EAnimMode::Crouch) { Go(ELoco::Crouch); break; }
		if (!bMoving && !bInput) { if (P.State == ELoco::Move || P.State == ELoco::Start || P.State == ELoco::Pivot) Go(ELoco::Stop); else if (P.State == ELoco::Stop ? P.StateTime >= T.StopTime : P.State != ELoco::TurnInPlace) Go(ELoco::Idle); break; }
		{
			const float Dot = bMoving && bInput ? (In.VelX * In.AccX + In.VelY * In.AccY) / (Speed * std::hypot(In.AccX, In.AccY)) : 1;
			if (bMoving && bInput && Speed > T.PivotMinSpeed && Dot < T.PivotDot) Go(ELoco::Pivot);
			else if (P.State == ELoco::Pivot && P.StateTime < T.PivotTime) {}
			else if (P.State == ELoco::Start ? P.StateTime >= T.StartTime : P.State == ELoco::Pivot || IsLanding(P.State)) Go(ELoco::Move);
			else if (!bInput && P.State == ELoco::Move) Go(ELoco::Stop);
			else if (!bInput && P.State == ELoco::Stop) {}
			else if (P.State != ELoco::Start && P.State != ELoco::Move) Go(ELoco::Start);
		}
	}
	// Turn in place: the feet hold while the body turns, then step round once the twist is large.
	P.bFeetPlanted = bGround && !bMoving && !bInput;
	if (P.bFeetPlanted)
	{
		P.RootYawOffset = std::clamp(WrapDeg(P.RootYawOffset - Turn), -T.OffsetMaxDeg, T.OffsetMaxDeg);
		if (P.State == ELoco::Idle && std::fabs(P.RootYawOffset) > T.TurnStartDeg) Go(ELoco::TurnInPlace);
		if (P.State == ELoco::TurnInPlace) { P.RootYawOffset = StepTo(P.RootYawOffset, 0, T.TurnRateDeg * Dt); if (std::fabs(P.RootYawOffset) < 1) Go(ELoco::Idle); }
	}
	else { P.RootYawOffset = StepTo(P.RootYawOffset, 0, T.OffsetBlendDeg * Dt); if (P.State == ELoco::TurnInPlace) Go(ELoco::Start); }
	const float Authored = In.Mode == EAnimMode::Crouch ? T.CrouchAuthored : In.Mode == EAnimMode::Swim ? T.SwimAuthored : In.bSprinting ? T.SprintAuthored : T.WalkAuthored;
	if (bMoving) StrideWarp(T, Speed, Authored, P.Stride, P.PlayRate); else P.Stride = P.PlayRate = 1;
}

/** Keeps a planted foot where it touched down. Lock comes from the animation's foot curve (1 planted, 0 moving). */
struct FFootLock
{
	float X = 0, Y = 0, Alpha = 0; bool bHeld = false;
	void Step(float Lock, float FootX, float FootY, float MaxStretch, float Dt)
	{
		const bool bWant = Lock > 0.9f;
		if (bWant && !bHeld) { if (Alpha <= 0.01f) { X = FootX; Y = FootY; } bHeld = Alpha <= 0.01f || std::hypot(FootX - X, FootY - Y) < MaxStretch; }
		if (!bWant || std::hypot(FootX - X, FootY - Y) > MaxStretch) bHeld = false;   // the leg would over-stretch: let go
		Alpha = StepTo(Alpha, bHeld ? 1.f : 0.f, Dt * 8);
	}
};

// ---- Aiming ----
struct FSpineSplit { float Spine[3] = {0, 0, 0}, Neck = 0, Head = 0; };
/** Shares an aim angle over the spine, so no single joint bends sharply. The parts always add up to the (limited) angle. */
inline FSpineSplit SplitAim(float Deg, float Limit = 90)
{
	Deg = std::clamp(WrapDeg(Deg), -Limit, Limit);
	FSpineSplit S; S.Spine[0] = Deg * 0.15f; S.Spine[1] = Deg * 0.25f; S.Spine[2] = Deg * 0.35f; S.Neck = Deg * 0.15f; S.Head = Deg * 0.10f; return S;
}

// ---- Actions ----
/** Upper-body actions, in replication order. Same order as EUCAction. */
enum class EAction : uint8_t { None, Equip, Holster, Inspect, ReloadFull, ReloadTactical, Harvest, Build, Heal, Shield, ThrowWindup, ThrowRelease, Emote, HitReact, Count };
enum class EAnimSlot : uint8_t { UpperBody, LeftArm, FullBody, Additive };
enum class EInterrupt : uint8_t { Damage, WeaponSwitch, Sprint, Move, Fire, Death };
struct FActionRule { EAnimSlot Slot; uint8_t Priority; float BlendIn, BlendOut; uint8_t StoppedBy; };
constexpr uint8_t StopBit(EInterrupt I) { return static_cast<uint8_t>(1u << static_cast<int>(I)); }
inline const FActionRule& ActionRule(EAction A)
{
	constexpr uint8_t D = StopBit(EInterrupt::Damage), W = StopBit(EInterrupt::WeaponSwitch), S = StopBit(EInterrupt::Sprint), M = StopBit(EInterrupt::Move), F = StopBit(EInterrupt::Fire), X = StopBit(EInterrupt::Death);
	static const FActionRule R[] = {
		{EAnimSlot::UpperBody, 0, 0, 0, 0},
		{EAnimSlot::UpperBody, 4, .08f, .15f, uint8_t(W | X)}, {EAnimSlot::UpperBody, 4, .05f, .10f, uint8_t(W | X)}, {EAnimSlot::UpperBody, 1, .15f, .20f, uint8_t(D | W | S | F | X)},
		{EAnimSlot::UpperBody, 3, .10f, .20f, uint8_t(W | X)}, {EAnimSlot::UpperBody, 3, .10f, .20f, uint8_t(W | X)},   // sprinting does not cancel a reload; the reload stops the sprint
		{EAnimSlot::UpperBody, 2, .05f, .15f, uint8_t(W | X)}, {EAnimSlot::LeftArm, 2, .05f, .15f, uint8_t(W | X)},
		{EAnimSlot::UpperBody, 3, .15f, .20f, uint8_t(W | X)}, {EAnimSlot::UpperBody, 3, .15f, .20f, uint8_t(W | X)},
		{EAnimSlot::UpperBody, 3, .10f, .10f, uint8_t(W | X)}, {EAnimSlot::UpperBody, 4, .03f, .20f, uint8_t(X)},
		{EAnimSlot::FullBody, 1, .20f, .20f, uint8_t(D | W | S | M | F | X)}, {EAnimSlot::Additive, 0, .03f, .20f, uint8_t(X)}};
	static_assert(sizeof(R) / sizeof(R[0]) == static_cast<int>(EAction::Count), "one rule per action");
	return R[std::min<int>(static_cast<int>(A), static_cast<int>(EAction::Count) - 1)];
}
inline bool StopsAction(EAction Playing, EInterrupt Why) { return Playing != EAction::None && (ActionRule(Playing).StoppedBy & StopBit(Why)) != 0; }
/** A new action replaces the playing one when its priority is equal or higher. Additive reactions never replace anything. */
inline bool CanStartAction(EAction Playing, EAction New)
{
	if (New == EAction::None || New >= EAction::Count) return false;
	return Playing == EAction::None || ActionRule(New).Slot == EAnimSlot::Additive || ActionRule(New).Priority >= ActionRule(Playing).Priority;
}
/** Play rate that makes a clip last as long as the server's timer. The server never waits for the clip. */
inline float FitRate(float ClipSeconds, float WantedSeconds) { return ClipSeconds > 0 && WantedSeconds > 0.01f ? std::clamp(ClipSeconds / WantedSeconds, 0.25f, 4.f) : 1.f; }

// ---- Hits and deaths ----
/** Where the hit came from, seen by the victim. */
enum class EHitSide : uint8_t { Front, Back, Left, Right };
struct FHitCue { EHitSide Side = EHitSide::Front; bool bHead = false; uint8_t Strength = 0; };   // Strength 0..7
/** DirX, DirY: the way the shot travels, in the victim's space (X forward, Y right). A shot travelling backwards (-X) came from the front. */
inline EHitSide HitSide(float DirX, float DirY) { return std::fabs(DirX) >= std::fabs(DirY) ? (DirX <= 0 ? EHitSide::Front : EHitSide::Back) : DirY > 0 ? EHitSide::Left : EHitSide::Right; }
inline uint8_t HitStrength(float Damage) { return static_cast<uint8_t>(std::clamp(Damage / 15.f, 0.f, 7.f)); }
/** One byte: side 2 bits, head 1 bit, strength 3 bits. */
inline uint8_t PackHit(const FHitCue& H) { return static_cast<uint8_t>(static_cast<int>(H.Side) | (H.bHead ? 4 : 0) | (std::min<int>(H.Strength, 7) << 3)); }
inline FHitCue UnpackHit(uint8_t B) { FHitCue H; H.Side = static_cast<EHitSide>(B & 3); H.bHead = (B & 4) != 0; H.Strength = (B >> 3) & 7; return H; }
enum class EDeathPose : uint8_t { Front, Back, Left, Right, Headshot, Fall, Storm, Explosion };
/** Which death to play. Explosions and falls start as a ragdoll straight away. */
inline EDeathPose DeathPose(const FHitCue& H, bool bFall, bool bStorm, bool bExplosion) { return bExplosion ? EDeathPose::Explosion : bFall ? EDeathPose::Fall : bStorm ? EDeathPose::Storm : H.bHead ? EDeathPose::Headshot : static_cast<EDeathPose>(H.Side); }
inline bool StartsAsRagdoll(EDeathPose P) { return P == EDeathPose::Fall || P == EDeathPose::Explosion; }
/** Ragdoll push, limited so bodies never fly off. */
inline float DeathImpulse(float Damage, bool bExplosion) { return std::clamp(Damage * (bExplosion ? 90.f : 45.f), 600.f, bExplosion ? 9000.f : 4500.f); }

/** At most Cap simulated bodies. Adding one more freezes the oldest. Frozen bodies keep their pose until they expire. */
template <class TId> struct TRagdollBudget
{
	struct FItem { TId Id; double Since; bool bFrozen; };
	std::size_t Cap = 8; double Life = 8;
	std::deque<FItem> Items;
	/** Returns true and sets OutFreeze when an older body has to stop simulating. */
	bool Add(const TId& Id, double Now, TId& OutFreeze)
	{
		std::size_t Active = 0; FItem* Oldest = nullptr;
		for (FItem& I : Items) if (!I.bFrozen) { ++Active; if (!Oldest) Oldest = &I; }
		const bool bFreeze = Cap > 0 && Active >= Cap;
		if (bFreeze) { Oldest->bFrozen = true; OutFreeze = Oldest->Id; }
		Items.push_back({Id, Now, false}); return bFreeze;
	}
	/** Returns true once per expired body, oldest first. */
	bool PopExpired(double Now, TId& Out) { if (Items.empty() || Now - Items.front().Since < Life) return false; Out = Items.front().Id; Items.pop_front(); return true; }
	std::size_t Active() const { return static_cast<std::size_t>(std::count_if(Items.begin(), Items.end(), [](const FItem& I) { return !I.bFrozen; })); }
};
}
