// UNIQUE COMBAT - Phase 08. Engine-free weapon rules: firing, spread, recoil, ammunition, reloading. Numbers come from Rules/WeaponTable.h.
// AUTHORITY ROLE: the client runs these to predict; the server runs the same ones and its result counts.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>
namespace UCRules {
enum class EFireMode : uint8_t { Semi, Auto, Burst, Bolt, Pump };
enum class EAmmo : uint8_t { None, Light, Medium, Heavy, Shells, Rockets, Count };
enum class EGunClass : uint8_t { Rifle, SMG, Shotgun, Sniper, Marksman, Pistol, LMG, Launcher };
enum class EWeaponPhase : uint8_t { Unequipped, Equipping, Idle, Firing, Reloading, Switching };
/** Lengths in cm, angles in degrees, times in seconds. */
struct FWeaponStats
{
	float Damage = 30.f, HeadMultiplier = 1.75f, LimbMultiplier = 0.9f, Structure = 1.f;
	float FalloffStart = 5000.f, FalloffEnd = 15000.f, MinDamageFraction = 0.5f, Range = 30000.f;
	float RoundsPerMinute = 360.f, BurstPause = 0.f, ReloadSeconds = 2.2f, TacticalSeconds = 1.8f, EquipSeconds = 0.4f;
	int32_t MagazineSize = 30, Pellets = 1;
	EFireMode Mode = EFireMode::Auto; bool bPerShell = false;
	float BaseSpreadDeg = 1.2f, MaxSpreadDeg = 5.f, SpreadPerShotDeg = 0.35f, SpreadRecoveryDelay = 0.12f, SpreadRecoveryDegPerSec = 6.f;
	float AdsSpreadMultiplier = 0.4f, MoveSpreadMultiplier = 1.5f, CrouchSpreadMultiplier = 0.8f, JumpSpreadMultiplier = 2.2f, SprintSpreadMultiplier = 1.8f, FirstShotMultiplier = 0.5f;
	float RecoilUp = 0.5f, RecoilSide = 0.2f;
	float AdsSeconds = 0.22f, Zoom = 1.f; bool bOverlay = false;
	float ProjectileSpeed = 0.f, Gravity = 0.f;   // 0 speed: instant hit
	float PenetrateCm = 0.f;
};
struct FWeaponRow { int32_t Id; const char* Name; EGunClass Class; EAmmo Ammo; FWeaponStats Stats; uint8_t MinRarity; float LootWeight; };

// ---- Rarity. Better weapons hit harder and reload faster; spread and recoil stay the same, so a found weapon never has to be learned again.
inline float RarityDamage(int R) { return 1.f + 0.05f * std::clamp(R, 0, 4); }
inline float RarityReload(int R) { return 1.f - 0.04f * std::clamp(R, 0, 4); }
inline int32_t AmmoCap(EAmmo A) { constexpr int32_t C[] = {0, 360, 300, 60, 60, 12}; return C[std::min<int>(static_cast<int>(A), 5)]; }

// ---- Random numbers shared by client and server
inline uint32_t MixSeed(uint32_t A, uint32_t B) { uint32_t H = A * 0x9E3779B1u ^ (B + 0x7F4A7C15u) * 0x85EBCA6Bu; H ^= H >> 15; H *= 0xC2B2AE35u; H ^= H >> 13; H *= 0x27D4EB2Fu; return H ^ H >> 16; }
inline double Unit(uint32_t H) { return H / 4294967296.0; }
/** Offset from the aim line in degrees. Even over the circle area. */
struct FSpreadOffset { double X = 0, Y = 0; };
/** Pellets fill rings, one sector each, so a shotgun blast is never all on one side. Same seed, same pattern, on every machine. */
inline FSpreadOffset SpreadOffset(uint32_t Seed, int Pellet, int Pellets, double SpreadDeg)
{
	const double U = Unit(MixSeed(Seed, Pellet * 2 + 1)), V = Unit(MixSeed(Seed, Pellet * 2 + 2)), Turn = Unit(MixSeed(Seed, 9999));
	const double R = std::sqrt(Pellets > 1 ? (Pellet + U) / Pellets : U) * SpreadDeg, A = 6.283185307179586 * (Pellets > 1 ? Turn + Pellet * 0.381966 + (V - .5) * .15 : V);   // golden angle between pellets
	return {R * std::cos(A), R * std::sin(A)};
}

// ---- Damage
inline float DamageAtDistance(const FWeaponStats& S, float DistCm, bool bHead)
{
	float A = S.FalloffEnd > S.FalloffStart ? (DistCm - S.FalloffStart) / (S.FalloffEnd - S.FalloffStart) : 0.f;
	A = std::clamp(A, 0.f, 1.f);
	return S.Damage * (1.f + (S.MinDamageFraction - 1.f) * A) * (bHead ? S.HeadMultiplier : 1.f);
}
/** What is left of a shot after a wall. Hardness: wood 1, plaster 0.7, stone 4, metal 6. 0 = stopped. */
inline float PenetrationScale(float PowerCm, float ThicknessCm, float Hardness)
{
	const float Need = ThicknessCm * Hardness; if (PowerCm <= 0 || Need >= PowerCm || !(Need >= 0)) return 0;
	return 0.85f - 0.5f * Need / PowerCm;
}

// ---- Firing
struct FWeaponState
{
	int32_t Ammo = 0; double NextFireTime = 0.0, ReloadEndTime = -1.0, EquipEnd = 0.0, LastShot = -1e9; float BloomDeg = 0.f;
	int32_t Burst = 0, Streak = 0;   // shots in this burst; shots in a row, for the recoil pattern
};
enum class EFireResult : uint8_t { Fired, TooSoon, Empty, Reloading, Equipping };
inline double FireInterval(const FWeaponStats& S) { return 60.0 / std::max(1.f, S.RoundsPerMinute); }
/** Bloom at a moment. Computed from the time of the last shot, not per frame, so frame rate changes nothing. */
inline float BloomAt(const FWeaponStats& S, const FWeaponState& W, double T) { return std::max(0.f, W.BloomDeg - S.SpreadRecoveryDegPerSec * static_cast<float>(std::max(0.0, T - W.LastShot - S.SpreadRecoveryDelay))); }
/**
 * One shot. The SERVER calls this per request. Tolerance: shots may arrive this much early, because packets bunch up and slow clients send two per frame.
 * The average rate cannot rise, since NextFireTime always moves on by a whole interval.
 */
inline EFireResult TryFire(const FWeaponStats& S, FWeaponState& W, double Now, double ToleranceSec = 0.03)
{
	if (W.ReloadEndTime >= 0.0 && !(S.bPerShell && W.Ammo > 0)) return EFireResult::Reloading;
	if (Now + 1e-9 < W.EquipEnd) return EFireResult::Equipping;
	if (W.Ammo <= 0) return EFireResult::Empty;
	if (Now + ToleranceSec + 1e-9 < W.NextFireTime) return EFireResult::TooSoon;
	W.ReloadEndTime = -1.0;   // a shell-by-shell reload gives way to a shot
	if (Now > W.NextFireTime + S.BurstPause) W.Burst = 0;
	W.NextFireTime = std::max(Now, W.NextFireTime) + FireInterval(S);
	if (S.Mode == EFireMode::Burst && ++W.Burst >= 3) { W.Burst = 0; W.NextFireTime += S.BurstPause; }
	W.BloomDeg = std::min(S.MaxSpreadDeg - S.BaseSpreadDeg, BloomAt(S, W, Now) + S.SpreadPerShotDeg);
	W.Streak = Now - W.LastShot < std::max(0.3, 2.5 * FireInterval(S)) ? W.Streak + 1 : 0;
	W.LastShot = std::max(W.LastShot, Now); --W.Ammo;
	return EFireResult::Fired;
}
/**
 * The trigger. Call every frame; it returns how many shots are due and each shot's own time and the state before it (for the spread), so 20 and 144 frames a second fire the same number.
 * At most four per frame: after a long freeze the missed shots are gone.
 */
struct FTrigger
{
	bool bHeld = false; int32_t Queue = 0;
	void Press(const FWeaponStats& S) { bHeld = true; if (S.Mode == EFireMode::Burst) { if (!Queue) Queue = 3; } else Queue = 1; }
	void Release(const FWeaponStats& S) { bHeld = false; if (S.Mode == EFireMode::Auto) Queue = 0; }
	void Clear() { bHeld = false; Queue = 0; }
	template <class FShoot> int32_t Step(const FWeaponStats& S, FWeaponState& W, double Now, double Dt, FShoot&& Shoot)
	{
		int32_t N = 0;
		while (N < 4 && (Queue > 0 || (bHeld && S.Mode == EFireMode::Auto)))
		{
			const double At = std::max(W.NextFireTime, Now - Dt);
			if (At > Now) break;
			const FWeaponState Before = W; const EFireResult R = TryFire(S, W, At, 0.0);
			if (R != EFireResult::Fired) { if (R == EFireResult::Empty || R == EFireResult::Reloading) Queue = 0; break; }
			Queue = std::max(0, Queue - 1); Shoot(At, Before); ++N;
		}
		return N;
	}
};

// ---- Accuracy
struct FAimContext { float Ads = 0, Speed01 = 0; bool bCrouched = false, bAirborne = false, bSprinting = false; };
/** Cone half-angle in degrees. The first shot after a rest is more accurate when aimed. */
inline float CurrentSpread(const FWeaponStats& S, const FWeaponState& W, const FAimContext& C, double T)
{
	const float Bloom = BloomAt(S, W, T); const bool bFirst = Bloom <= 0.f && T - W.LastShot > 0.35;
	float M = 1.f + (S.AdsSpreadMultiplier - 1.f) * std::clamp(C.Ads, 0.f, 1.f);
	M *= 1.f + (S.MoveSpreadMultiplier - 1.f) * std::clamp(C.Speed01, 0.f, 1.f);
	if (C.bAirborne) M *= S.JumpSpreadMultiplier; else if (C.bCrouched) M *= S.CrouchSpreadMultiplier;
	if (C.bSprinting) M *= S.SprintSpreadMultiplier;
	if (bFirst && S.Pellets == 1) M *= 1.f + (S.FirstShotMultiplier - 1.f) * std::clamp(C.Ads, 0.f, 1.f);
	return (S.BaseSpreadDeg + Bloom) * M;
}

// ---- Recoil
struct FKick { double Up = 0, Side = 0; };
/** The learned part: climbs, then sways from side to side. The same for the same weapon every time; only a tenth is random. */
inline FKick RecoilKick(const FWeaponStats& S, int32_t WeaponId, int32_t Shot, uint32_t Seed, float Ads, bool bCrouched)
{
	const double Lead = Unit(MixSeed(static_cast<uint32_t>(WeaponId), 17)) < .5 ? -1 : 1, Period = 9 + Unit(MixSeed(static_cast<uint32_t>(WeaponId), 18)) * 6;
	const double Climb = Shot < 8 ? 1.0 - Shot * 0.05 : 0.6, Wander = std::sin(6.2831853 * Shot / Period) * Lead + (Shot < 4 ? 0 : 0.15 * Lead);
	const double M = (1 - 0.2 * std::clamp(Ads, 0.f, 1.f)) * (bCrouched ? 0.85 : 1.0);
	return {S.RecoilUp * Climb * M * (0.95 + 0.1 * Unit(MixSeed(Seed, 31))), S.RecoilSide * M * (Wander * 0.9 + 0.2 * (Unit(MixSeed(Seed, 32)) - .5))};
}
/** Turns kicks into view movement. After a rest the view comes back by what the player did not already pull down. */
struct FRecoil
{
	FKick Pending, Owed; double Rest = 0;
	void Kick(const FKick& K) { Pending.Up += K.Up; Pending.Side += K.Side; Rest = 0; }
	/** PlayerUp: how far the player moved the view up in this frame, negative for pulling down. Returns the view change. */
	FKick Step(double Dt, double PlayerUp)
	{
		const double A = 1 - std::exp(-Dt * 35); FKick D{Pending.Up * A, Pending.Side * A};
		Pending.Up -= D.Up; Pending.Side -= D.Side; Owed.Up += D.Up; Owed.Side += D.Side;
		if (PlayerUp < 0) Owed.Up = std::max(0.0, Owed.Up + PlayerUp);
		if ((Rest += Dt) > 0.16) { const double B = 1 - std::exp(-Dt * 8); D.Up -= Owed.Up * B; D.Side -= Owed.Side * B; Owed.Up -= Owed.Up * B; Owed.Side -= Owed.Side * B; }
		return D;
	}
};

// ---- Reloading. Times are the server's.
inline float ReloadTime(const FWeaponStats& S, const FWeaponState& W, int Rarity) { return (!S.bPerShell && W.Ammo > 0 ? S.TacticalSeconds : S.ReloadSeconds) * RarityReload(Rarity); }
inline bool StartReload(const FWeaponStats& S, FWeaponState& W, int32_t Reserve, double Now, int Rarity = 0)
{
	if (W.ReloadEndTime >= 0.0 || W.Ammo >= S.MagazineSize || Reserve <= 0 || Now < W.EquipEnd) return false;
	W.ReloadEndTime = Now + ReloadTime(S, W, Rarity); return true;
}
/** Completes a due reload: a whole magazine, or one shell and on to the next. Returns rounds taken from reserve. */
inline int32_t FinishReload(const FWeaponStats& S, FWeaponState& W, int32_t& Reserve, double Now, int Rarity = 0)
{
	if (W.ReloadEndTime < 0.0 || Now < W.ReloadEndTime) return 0;
	const double Due = W.ReloadEndTime; W.ReloadEndTime = -1.0;
	const int32_t Take = std::max(0, std::min({S.MagazineSize - W.Ammo, Reserve, S.bPerShell ? 1 : S.MagazineSize}));
	W.Ammo += Take; Reserve -= Take;
	if (S.bPerShell && W.Ammo < S.MagazineSize && Reserve > 0) W.ReloadEndTime = Due + ReloadTime(S, W, Rarity);
	return Take;
}
inline void CancelReload(FWeaponState& W) { W.ReloadEndTime = -1.0; }
/** Another weapon comes to hand. Its fire timer starts behind the equip time, so switching is never faster than waiting. */
inline void Equip(FWeaponState& W, float EquipSeconds, double Now) { CancelReload(W); W.BloomDeg = 0; W.Burst = W.Streak = 0; W.EquipEnd = Now + EquipSeconds; W.NextFireTime = std::max(W.NextFireTime, W.EquipEnd); W.LastShot = -1e9; }
inline EWeaponPhase Phase(const FWeaponStats& S, const FWeaponState& W, double Now) { return Now < W.EquipEnd ? EWeaponPhase::Equipping : W.ReloadEndTime >= 0 ? EWeaponPhase::Reloading : Now - W.LastShot < FireInterval(S) ? EWeaponPhase::Firing : EWeaponPhase::Idle; }
}
