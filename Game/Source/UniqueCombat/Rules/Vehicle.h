// UNIQUE COMBAT - Phase 07. Driving. One function moves a vehicle on the client and on the server, so prediction and truth agree.
// Why not Chaos Vehicles: Docs/decisions/ADR-0004-vehicles.md.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <vector>
namespace UCRules {
enum class EVehicle : uint8_t { Sedan, Pickup, Quad, Speedboat, Count };
struct FVehicleTuning { const char* Name; float MaxSpeed, Reverse, Accel, Brake, Steer, Grip, SlideGrip, Health; int Seats; float HalfL, HalfW, HalfH; bool bBoat; };   // cm, cm/s, degrees/s
inline const FVehicleTuning& VehicleTuning(EVehicle V)
{
	static const FVehicleTuning T[] = {
		{"Meridian Sedan", 2900, 900, 900, 2200, 95, 7, 1.6f, 900, 4, 230, 95, 70, false}, {"Ridgeback Pickup", 2500, 900, 1000, 2200, 85, 6, 1.8f, 1200, 4, 260, 105, 95, false},
		{"Burr Quad", 2300, 800, 1200, 2000, 120, 6, 1.4f, 550, 2, 110, 65, 60, false}, {"Skimmer Speedboat", 2600, 500, 700, 700, 70, 1.6f, 1.1f, 800, 4, 280, 110, 70, true}};
	return T[static_cast<int>(V) % static_cast<int>(EVehicle::Count)];
}
struct FVehicleInput { float Throttle = 0, Steer = 0; bool bHandbrake = false; float Dt = 0; uint32_t Seq = 0; };
struct FVehicleState { double X = 0, Y = 0, Yaw = 0, VX = 0, VY = 0; };
inline bool IsInputValid(const FVehicleInput& I) { return std::isfinite(I.Throttle) && std::isfinite(I.Steer) && std::isfinite(I.Dt) && std::fabs(I.Throttle) <= 1.001f && std::fabs(I.Steer) <= 1.001f && I.Dt > 0 && I.Dt <= .0501f; }
inline double ForwardSpeed(const FVehicleState& S) { const double A = S.Yaw * 0.017453292519943295; return S.VX * std::cos(A) + S.VY * std::sin(A); }
/** SpeedScale: damaged engine, or off-road for the sedan. bGrounded: without ground or water only drag acts. */
inline void StepVehicle(const FVehicleTuning& T, FVehicleState& S, const FVehicleInput& In, float SpeedScale, bool bGrounded)
{
	const double Dt = In.Dt; double A = S.Yaw * 0.017453292519943295, F = ForwardSpeed(S), L = -S.VX * std::sin(A) + S.VY * std::cos(A);
	if (bGrounded)
	{
		const double Max = T.MaxSpeed * SpeedScale, Back = -T.Reverse * SpeedScale, Th = In.Throttle;
		if (In.bHandbrake) { F -= std::clamp(F, -T.Brake * .6 * Dt, T.Brake * .6 * Dt); }
		else if (Th > 0) F = F < 0 ? std::min(0., F + T.Brake * Dt) : F < Max ? std::min(Max, F + T.Accel * Th * (1 - .7 * F / Max) * Dt) : std::max(Max, F - T.Accel * Dt);
		else if (Th < 0) F = F > 0 ? std::max(0., F - T.Brake * -Th * Dt) : std::max(Back, F + T.Accel * Th * Dt);
		else F -= std::clamp(F, -250 * Dt, 250 * Dt);
		const double Turn = std::clamp(F / 700, -1., 1.) * (1 - .45 * std::min(1., std::fabs(F) / T.MaxSpeed)) * (In.bHandbrake ? 1.35 : 1);
		S.Yaw += In.Steer * T.Steer * Turn * Dt; S.Yaw -= 360 * std::floor((S.Yaw + 180) / 360);
		L *= std::exp(-(In.bHandbrake ? T.SlideGrip : T.Grip) * Dt);
		// Sideways speed was measured before turning, so the body turns first and the tyres pull the speed round after it.
		const double Old = A; A = S.Yaw * 0.017453292519943295; const double D = A - Old, F2 = F * std::cos(D) + L * std::sin(D), L2 = -F * std::sin(D) + L * std::cos(D); F = F2; L = L2;
	}
	S.VX = F * std::cos(A) - L * std::sin(A); S.VY = F * std::sin(A) + L * std::cos(A); S.X += S.VX * Dt; S.Y += S.VY * Dt;
}
/** The server lets a driver spend as much driving time as really passed, with a small reserve for jitter. Stops speed hacks by sending more moves. */
struct FTimeBank { double Left = .25, Last = -1; void Tick(double Now) { if (Last >= 0) Left = std::min(.25, Left + std::max(0., Now - Last)); Last = Now; } bool Spend(double Dt) { if (Dt > Left + 1e-9) return false; Left -= Dt; return true; } };
/** Client side: keep moves until the server confirms them, then replay the rest on its state. */
struct FVehiclePrediction
{
	std::vector<FVehicleInput> Open;
	void Sent(const FVehicleInput& I) { Open.push_back(I); if (Open.size() > 128) Open.erase(Open.begin()); }
	template <class FMove> FVehicleState Replay(FVehicleState Truth, uint32_t Acked, FMove&& Move) { Open.erase(std::remove_if(Open.begin(), Open.end(), [Acked](const FVehicleInput& I) { return static_cast<int32_t>(I.Seq - Acked) <= 0; }), Open.end()); for (const FVehicleInput& I : Open) Move(Truth, I); return Truth; }
};
/** Run-over damage for a speed in cm/s. Capped below full health and shield, so a hit alone never ends a fresh player. */
inline float RunOverDamage(double Speed) { const double Kmh = Speed * .036; return Kmh < 15 ? 0 : static_cast<float>(std::min(80., (Kmh - 15) * 1.1)); }
inline float RamDamage(double Speed) { const double Kmh = Speed * .036; return Kmh < 12 ? 0 : static_cast<float>(std::min(400., Kmh * 4)); }   // against walls and other vehicles
inline float RamSelfDamage(double Speed) { return RamDamage(Speed) * .18f; }
/** Below 30 percent health the engine loses power. */
inline float EngineScale(float Health, float Max) { return Health <= 0 ? 0 : Health < Max * .3f ? .65f : 1; }
/** Seats hold player numbers, 0 is empty. Seat 0 drives. */
inline int FindSeat(const std::vector<int>& S, int Wanted = -1) { if (Wanted >= 0 && Wanted < static_cast<int>(S.size()) && S[static_cast<size_t>(Wanted)] == 0) return Wanted; for (size_t i = 0; i < S.size(); ++i) if (S[i] == 0) return static_cast<int>(i); return -1; }
inline bool SwapSeat(std::vector<int>& S, int Player, int To) { if (To < 0 || To >= static_cast<int>(S.size()) || S[static_cast<size_t>(To)] != 0) return false; for (int& P : S) if (P == Player) { P = 0; S[static_cast<size_t>(To)] = Player; return true; } return false; }
}
