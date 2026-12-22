// UNIQUE COMBAT - Phase 23. Performance rules: device tiers, per-system frame budgets, thermal controller, regression checker, memory/package budgets.
// AUTHORITY ROLE: CLIENT only (the dedicated server has its own tick budget in Docs/net/tuning.md). Numbers are targets to be confirmed on real devices; nothing here is a measurement.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <map>
#include <string>
#include <vector>
namespace UCRules {
enum class EDeviceTier : uint8_t { PcLow, PcMid, PcHigh, PhoneLow, PhoneMid, PhoneHigh, Tablet };
struct FTierBudget { EDeviceTier Tier; const char* Name; double TargetFps; double FrameMs; double GameThreadMs, RenderThreadMs, GpuMs; int RenderScalePct; int MemoryMb; int ShadowRes; int ViewDistancePct; int ParticleBudget; int MaxDrawCalls; };
inline const std::vector<FTierBudget>& TierBudgets()
{
	static const std::vector<FTierBudget> T = {
		{EDeviceTier::PcLow, "pc_low", 60, 16.6, 7.0, 7.0, 15.0, 80, 6000, 1024, 70, 4000, 3500},
		{EDeviceTier::PcMid, "pc_mid", 60, 16.6, 6.0, 6.0, 14.0, 100, 8000, 2048, 100, 8000, 4500},
		{EDeviceTier::PcHigh, "pc_high", 144, 6.9, 3.5, 3.5, 6.5, 100, 12000, 4096, 100, 16000, 6000},
		{EDeviceTier::PhoneLow, "phone_low", 30, 33.3, 14.0, 12.0, 30.0, 60, 2200, 512, 50, 1500, 1200},
		{EDeviceTier::PhoneMid, "phone_mid", 40, 25.0, 11.0, 9.0, 22.0, 75, 3000, 1024, 70, 2500, 1800},
		{EDeviceTier::PhoneHigh, "phone_high", 60, 16.6, 7.0, 7.0, 15.0, 85, 4000, 1024, 85, 4000, 2500},
		{EDeviceTier::Tablet, "tablet", 60, 16.6, 7.0, 7.0, 15.0, 80, 4000, 1024, 80, 4000, 2800}};
	return T;
}
inline const FTierBudget& BudgetFor(EDeviceTier T) { for (const FTierBudget& B : TierBudgets()) if (B.Tier == T) return B; return TierBudgets()[0]; }
/** Picks a tier from facts the engine can read: platform, memory and GPU score. Unknown means the low tier: a wrong guess on the safe side is better than a slideshow. */
inline EDeviceTier ClassifyDevice(bool bMobile, bool bTablet, int RamMb, int GpuScore)
{
	if (bMobile && bTablet) return EDeviceTier::Tablet;
	if (bMobile) return RamMb >= 8000 && GpuScore >= 70 ? EDeviceTier::PhoneHigh : RamMb >= 4500 && GpuScore >= 40 ? EDeviceTier::PhoneMid : EDeviceTier::PhoneLow;
	return RamMb >= 16000 && GpuScore >= 75 ? EDeviceTier::PcHigh : RamMb >= 8000 && GpuScore >= 40 ? EDeviceTier::PcMid : EDeviceTier::PcLow;
}
/** Budgets must add up: the three thread budgets cannot exceed what the frame allows when overlapped (game and render run in parallel with the GPU, so the largest must fit and game+render must not exceed 1.2x the frame). */
inline bool BudgetIsConsistent(const FTierBudget& B) { return std::max({B.GameThreadMs, B.RenderThreadMs, B.GpuMs}) <= B.FrameMs && B.GameThreadMs + B.RenderThreadMs <= B.FrameMs * 1.2 && std::abs(1000.0 / B.TargetFps - B.FrameMs) < 0.2; }
// ----- thermal controller
enum class EThermal : uint8_t { Nominal, Fair, Serious, Critical };
struct FThermalPlan { int FpsCap; int RenderScalePct; int EffectsPct; bool bWarn; };
inline FThermalPlan ThermalPlan(EThermal T, int BaseFps, int BaseScale)
{
	switch (T) { case EThermal::Nominal: return {BaseFps, BaseScale, 100, false}; case EThermal::Fair: return {BaseFps, std::max(50, BaseScale - 10), 85, false};
	case EThermal::Serious: return {std::min(BaseFps, 30), std::max(50, BaseScale - 20), 60, true}; case EThermal::Critical: return {20, 50, 30, true}; } return {BaseFps, BaseScale, 100, false};
}
/** Moves one step at a time and only after the new level has held for 10 seconds going down (hotter) and 30 seconds going up (cooler), so the game does not flicker between plans. */
struct FThermalController { EThermal Level = EThermal::Nominal; EThermal Seen = EThermal::Nominal; double Held = 0; int Changes = 0;
	void Tick(double Dt, EThermal Reported) { if (Reported != Seen) { Seen = Reported; Held = Dt; } else Held += Dt; if (Seen == Level) return; const bool bHotter = (int)Seen > (int)Level; if (Held >= (bHotter ? 10.0 : 30.0)) { Level = (EThermal)((int)Level + (bHotter ? 1 : -1)); Held = 0; ++Changes; } } };
// ----- frame statistics and regression checking
struct FFrameStats { double Avg = 0, P95 = 0, P99 = 0, Worst = 0; int Hitches = 0; };
inline FFrameStats Analyse(std::vector<double> Ms, double HitchMs)
{
	FFrameStats S; if (Ms.empty()) return S; double Sum = 0; for (double V : Ms) { Sum += V; S.Worst = std::max(S.Worst, V); S.Hitches += V > HitchMs; } S.Avg = Sum / Ms.size(); std::sort(Ms.begin(), Ms.end());
	auto Pct = [&](double P) { return Ms[std::min(Ms.size() - 1, (size_t)std::ceil(P * Ms.size()) - 1)]; }; S.P95 = Pct(0.95); S.P99 = Pct(0.99); return S;
}
/** A build regresses if the P95 frame time is more than 5% (or 0.3 ms) worse than the baseline, or the 1% low is more than 10% worse, or memory grew over 3%. Returns problems. */
struct FPerfSample { double P95Ms = 0, P99Ms = 0, MemoryMb = 0; };
inline std::vector<std::string> PerfRegression(const FPerfSample& Base, const FPerfSample& Now)
{
	std::vector<std::string> P; if (Now.P95Ms > Base.P95Ms * 1.05 && Now.P95Ms - Base.P95Ms > 0.3) P.push_back("p95"); if (Now.P99Ms > Base.P99Ms * 1.10 && Now.P99Ms - Base.P99Ms > 0.5) P.push_back("p99"); if (Now.MemoryMb > Base.MemoryMb * 1.03) P.push_back("memory"); return P;
}
/** Package size: base install must fit the store limit (Android base 200 MB over Play, then on-demand packs); chunk sizes are checked one by one. */
struct FChunk { std::string Name; double Mb; bool bBase; };
inline std::vector<std::string> PackageProblems(const std::vector<FChunk>& Chunks, double BaseLimitMb, double ChunkLimitMb)
{
	std::vector<std::string> P; double Base = 0; for (const FChunk& C : Chunks) { if (C.bBase) Base += C.Mb; if (C.Mb > ChunkLimitMb) P.push_back("chunk too large: " + C.Name); } if (Base > BaseLimitMb) P.push_back("base install too large"); return P;
}
/** Streaming: textures fit in the pool, otherwise the pool keeps the nearest and lowers the rest by one mip step until it fits. Returns the number of mip drops needed (0 = fits). */
inline int MipDropsNeeded(double PoolMb, std::vector<double> TextureMb) { int Drops = 0; auto Total = [&]() { double S = 0; for (double T : TextureMb) S += T; return S; }; while (Total() > PoolMb && Drops < 8) { for (double& T : TextureMb) T *= 0.25; ++Drops; } return Drops; }
}
