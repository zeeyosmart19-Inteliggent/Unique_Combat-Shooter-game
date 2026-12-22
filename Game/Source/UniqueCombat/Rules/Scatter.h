// UNIQUE COMBAT - Phase 06. Where trees, rocks and scrap that can be harvested stand. Deterministic, the same for every graphics setting:
// only grass may get thinner on low settings, so nobody sees through cover that others have.
#pragma once
#include <cmath>
#include <cstring>
#include <vector>
#include "Rules/Layout.h"
namespace UCRules {
enum class EBiome : uint8_t { Temperate, Tropical, Desert, Farmland, Residential, Alpine, Count };
inline EBiome BiomeAt(double X, double Y)
{
	if (std::hypot((X - 74000) / 1.15, Y - 47000) < 29000) return EBiome::Desert;
	if (Y < -42000 && X > 15000) return EBiome::Alpine;
	if (std::hypot((X + 80000) / 33000, (Y - 8000) / 30000) < 1) return EBiome::Farmland;
	if (std::hypot(X + 28000, Y - 39000) < 20000) return EBiome::Residential;
	if (Y > 55000) return EBiome::Tropical;
	return EBiome::Temperate;
}
/** Plants and rocks per hectare that block shots, and how they split into timber, stone and scrap. */
struct FBiomeCover { const char* Name; double PerHectare, Timber, Stone; };
inline const FBiomeCover& CoverOf(EBiome B) { static const FBiomeCover T[] = {{"temperate", 42, .78, .18}, {"tropical", 24, .8, .14}, {"desert", 12, .2, .72}, {"farmland", 7, .7, .1}, {"residential", 18, .7, .08}, {"alpine", 26, .55, .42}}; return T[static_cast<int>(B)]; }
struct FPlant { double X, Y; uint8_t Material; float Size; EBiome Biome; };
inline double RoadDistance(double X, double Y) { double Best = 1e18; constexpr int N = sizeof(WorldRoads) / sizeof(WorldRoads[0]); for (int i = 1; i < N; ++i) { if (WorldRoads[i].bBreak) continue; const double AX = WorldRoads[i - 1].X, AY = WorldRoads[i - 1].Y, DX = WorldRoads[i].X - AX, DY = WorldRoads[i].Y - AY, T = std::min(1., std::max(0., ((X - AX) * DX + (Y - AY) * DY) / std::max(1., DX * DX + DY * DY))); Best = std::min(Best, std::hypot(X - AX - DX * T, Y - AY - DY * T)); } return Best; }
inline bool IsWaterAt(double X, double Y) { for (const FLakeData& L : WorldLakes) if (std::hypot((X - L.X) / L.RX, (Y - L.Y) / L.RY) < 1.15) return true; constexpr int N = sizeof(WorldRiver) / sizeof(WorldRiver[0]); for (int i = 1; i < N; ++i) { const double AX = WorldRiver[i - 1].X, AY = WorldRiver[i - 1].Y, DX = WorldRiver[i].X - AX, DY = WorldRiver[i].Y - AY, T = std::min(1., std::max(0., ((X - AX) * DX + (Y - AY) * DY) / std::max(1., DX * DX + DY * DY))); if (std::hypot(X - AX - DX * T, Y - AY - DY * T) < WorldRiver[i].Width / 2 + 300) return true; } return false; }
/** Share: part of the full density. Cells of 12 m with one try each, so plants never overlap. */
inline std::vector<FPlant> Scatter(uint32_t Seed, double Share)
{
	std::vector<FPlant> Out; const double Cell = 1200, Half = 112000; const int N = static_cast<int>(2 * Half / Cell);
	for (int j = 0; j < N; ++j) for (int i = 0; i < N; ++i)
	{
		FRng R(Seed + static_cast<uint32_t>(j * N + i) * 2246822519u); const double X = -Half + (i + .15 + .7 * R.Unit()) * Cell, Y = -Half + (j + .15 + .7 * R.Unit()) * Cell; const double Roll = R.Unit(), Pick = R.Unit(), Size = R.Unit();
		if (std::hypot(X, Y) > 104000) continue; const EBiome B = BiomeAt(X, Y); const FBiomeCover& C = CoverOf(B); if (Roll > C.PerHectare * .0144 * Share) continue;
		bool bKeep = RoadDistance(X, Y) > 900 && !IsWaterAt(X, Y);
		for (const FWorldPoi& P : WorldPois) if (std::hypot(X - P.X, Y - P.Y) < P.Radius + 300) bKeep = false;   // locations place their own cover
		if (bKeep) Out.push_back({X, Y, static_cast<uint8_t>(Pick < C.Timber ? 0 : Pick < C.Timber + C.Stone ? 1 : 2), static_cast<float>(.8 + .5 * Size), B});
	}
	return Out;
}
}
