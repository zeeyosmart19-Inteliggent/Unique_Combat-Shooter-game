// UNIQUE COMBAT - Phases 06-07. Turns a building type into boxes, doors, windows, stairs, ladders and loot places, and the tunnels into rooms.
// Engine-free and deterministic: server and clients build the same world from the same table. Grid: 4 m modules, centimetres.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstring>
#include <queue>
#include <string>
#include <vector>
#include "Rules/WorldTable.h"
namespace UCRules {
/** Centre and full size. */
struct FBox { double X, Y, Z, SX, SY, SZ; bool bGlass = false; };
enum class EOpening : uint8_t { Single, Double, Garage, Lift };
/** Bottom centre of the opening. bAlongY: the wall runs along Y, so you walk through it along X. */
struct FDoorway { double X, Y, Z, Width, Height; bool bAlongY; EOpening Kind; bool bOutside; };
struct FSpot { double X, Y, Z; int Yaw; };
struct FCell { int X, Y, Floor; bool operator==(const FCell& O) const { return X == O.X && Y == O.Y && Floor == O.Floor; } };
struct FPass { int A, B; };
struct FLayout {
	std::vector<FBox> Boxes; std::vector<FDoorway> Doors; std::vector<FSpot> Chests, Loot, Ladders; double LadderLength = 0; bool bLift = false; FSpot Lift{}; int LiftStops = 0; double Storey = 300, W = 0, D = 0, Height = 0;
	/** For tests and bots: usable cells, and which are joined on foot. Number 0 is outside. */
	std::vector<FCell> Cells; std::vector<FPass> Passes; std::vector<int> FrontDoors;
};
struct FRng { uint32_t S; explicit FRng(uint32_t Seed) : S(Seed * 2654435761u + 1u) { if (!S) S = 1; Next(); Next(); } uint32_t Next() { S ^= S << 13; S ^= S >> 17; S ^= S << 5; return S; } double Unit() { return (Next() & 0xFFFFFF) / 16777216.; } int Below(int N) { return N > 0 ? static_cast<int>(Next() % static_cast<uint32_t>(N)) : 0; } };
constexpr double Module = 400, WallThick = 20;

/** Joins boxes that form one bigger box. Fewer instances and fewer collision shapes. */
inline void MergeBoxes(std::vector<FBox>& B)
{
	for (int Axis = 0; Axis < 3; ++Axis)
	{
		auto C = [Axis](const FBox& b) { return Axis == 0 ? b.X : Axis == 1 ? b.Y : b.Z; }; auto S = [Axis](const FBox& b) { return Axis == 0 ? b.SX : Axis == 1 ? b.SY : b.SZ; };
		auto Key = [Axis](const FBox& b) { double K[5]; int n = 0; if (Axis != 0) { K[n++] = b.X; K[n++] = b.SX; } if (Axis != 1) { K[n++] = b.Y; K[n++] = b.SY; } if (Axis != 2) { K[n++] = b.Z; K[n++] = b.SZ; } K[4] = b.bGlass; std::vector<long> R; for (double v : K) R.push_back(std::lround(v * 10)); return R; };
		std::vector<std::pair<std::vector<long>, FBox>> L; for (const FBox& b : B) L.push_back({Key(b), b});
		std::sort(L.begin(), L.end(), [&](const auto& a, const auto& b) { return a.first != b.first ? a.first < b.first : C(a.second) < C(b.second); });
		std::vector<FBox> Out; std::vector<long> Was;
		for (auto& [K, b] : L)
		{
			if (!Out.empty() && K == Was && !b.bGlass) { FBox& p = Out.back(); const double End = C(p) + S(p) / 2, From = C(b) - S(b) / 2; if (std::fabs(End - From) < .5) { const double Lo = C(p) - S(p) / 2, Hi = C(b) + S(b) / 2, Mid = (Lo + Hi) / 2, Size = Hi - Lo; (Axis == 0 ? p.X : Axis == 1 ? p.Y : p.Z) = Mid; (Axis == 0 ? p.SX : Axis == 1 ? p.SY : p.SZ) = Size; continue; } }
			Out.push_back(b); Was = K;
		}
		B = Out;
	}
}

namespace LayoutImpl {
enum class EEdge : uint8_t { Open, Wall, Door, Window, Wide, Rail };
enum class EUse : uint8_t { Room, Stair, Hole, Lift };
struct FUnion { std::vector<int> P; explicit FUnion(int N) : P(N) { for (int i = 0; i < N; ++i) P[i] = i; } int Find(int A) { while (P[A] != A) A = P[A] = P[P[A]]; return A; } bool Join(int A, int B) { A = Find(A); B = Find(B); if (A == B) return false; P[A] = B; return true; } };
/** One 4 m wall piece, centre (X, Y), from height Z up to Top. */
inline void Wall(FLayout& L, double X, double Y, double Z, double H, bool bAlongY, EEdge E, bool bOutside)
{
	auto Put = [&](double Off, double Z0, double Len, double Tall, bool bGlass = false) { if (Len < 1 || Tall < 1) return; const double T = bGlass ? 4 : WallThick; L.Boxes.push_back(bAlongY ? FBox{X, Y + Off, Z0 + Tall / 2, T, Len, Tall, bGlass} : FBox{X + Off, Y, Z0 + Tall / 2, Len, T, Tall, bGlass}); };
	if (E == EEdge::Open) return;
	if (E == EEdge::Wall) { Put(0, Z, Module, H); return; }
	if (E == EEdge::Rail) { Put(0, Z, Module, 100); return; }
	const double Wide = E == EEdge::Wide ? 320 : E == EEdge::Window ? 180 : 120, From = E == EEdge::Window ? 100 : 0, Tall = E == EEdge::Wide ? std::min(H - 30, 300.) : E == EEdge::Window ? 120 : 230, Side = (Module - Wide) / 2;
	Put(-(Wide + Side) / 2, Z, Side, H); Put((Wide + Side) / 2, Z, Side, H); Put(0, Z, Wide, From); Put(0, Z + From + Tall, Wide, H - From - Tall);
	if (E == EEdge::Window) Put(0, Z + From, Wide, Tall, true);
	else L.Doors.push_back({X, Y, Z, Wide, Tall, bAlongY, E == EEdge::Wide ? EOpening::Garage : EOpening::Single, bOutside});
}
}

inline FLayout BuildTower(const FBuildingType& T)
{
	FLayout L; const double H = T.Floors * T.Storey; L.W = L.D = Module; L.Height = H; L.Storey = T.Storey;
	if (!std::strcmp(T.Name, "silo") || !std::strcmp(T.Name, "lighthouse") || !std::strcmp(T.Name, "windmill")) L.Boxes.push_back({0, 0, H / 2, Module, Module, H});
	else { for (double X : {-185., 185.}) for (double Y : {-185., 185.}) L.Boxes.push_back({X, Y, (H - 20) / 2, 30, 30, H - 20}); L.Boxes.push_back({0, 0, H - 10, Module, Module, 20}); }
	for (double S : {-1., 1.}) L.Boxes.push_back({0, S * 195, H + 50, Module, 10, 100});
	L.Boxes.push_back({-195, 0, H + 50, 10, Module, 100}); for (double S : {-1., 1.}) L.Boxes.push_back({195, S * 125, H + 50, 10, 150, 100});   // gap above the ladder
	L.Ladders.push_back({Module / 2 + 5, 0, 0, 0}); L.LadderLength = H; L.Cells = {{0, 0, T.Floors}}; L.Passes = {{0, 1}}; L.FrontDoors = {1};
	for (int i = 0; i < T.Chests; ++i) L.Chests.push_back({-120, -120. + 100 * i, H, 0});
	for (int i = 0; i < T.Loot; ++i) L.Loot.push_back({-40. + 80 * (i % 2), 110. - 90 * (i / 2), H, 0});
	return L;
}
inline FLayout BuildBuilding(const FBuildingType& T, uint32_t Seed)
{
	using namespace LayoutImpl;
	if (T.W == 1) return BuildTower(T);
	FLayout L; FRng R(Seed); const int W = T.W, D = T.D, F = T.Floors, Top = F + (T.bRoof ? 1 : 0), Run = T.Storey >= 400 ? 2 : 1; const double H = T.Storey, WallH = H - WallThick;
	L.W = W * Module; L.D = D * Module; L.Height = F * H; L.Storey = H;
	auto CX = [&](int x) { return (x - W / 2. + .5) * Module; }; auto CY = [&](int y) { return (y - D / 2. + .5) * Module; };
	auto StairCol = [&](int f) { return f % 2 ? W - 1 : 0; }; const int LX = W / 2, LY = D - 1;
	auto Use = [&](int x, int y, int f) { if (T.bLift && x == LX && y == LY && f < F) return EUse::Lift; const bool Row = y >= 1 && y <= Run; if (Row && f + 1 < Top && f < F && x == StairCol(f)) return EUse::Stair; if (Row && f > 0 && x == StairCol(f - 1)) return EUse::Hole; return EUse::Room; };
	std::vector<int> Id(static_cast<size_t>(W * D * (F + 1)), 0); auto At = [&](int x, int y, int f) -> int& { return Id[static_cast<size_t>((f * D + y) * W + x)]; };
	for (int f = 0; f < Top; ++f) for (int y = 0; y < D; ++y) for (int x = 0; x < W; ++x) if (Use(x, y, f) == EUse::Room) { L.Cells.push_back({x, y, f}); At(x, y, f) = static_cast<int>(L.Cells.size()); }
	const int Mid = std::max(1, (W - 1) / 2); std::vector<std::vector<int>> Out = {{Mid, 0, 0}, {T.bLift && Mid == LX ? Mid - 1 : Mid, D - 1, 1}, {W - 1, D - 1, 2}, {0, D - 1, 3}};   // cell and side: front, back, right, left
	if (T.bLift && Out[1][0] < 1) Out[1][0] = 1;
	for (int f = 0; f < F; ++f)
	{
		const double Z = f * H; std::vector<std::vector<EEdge>> V(W + 1, std::vector<EEdge>(D, EEdge::Wall)), U(W, std::vector<EEdge>(D + 1, EEdge::Wall));
		for (int y = 0; y < D; ++y) for (int x = 0; x < W; ++x)
		{
			const bool bRoom = Use(x, y, f) == EUse::Room; auto Win = [&] { return bRoom && R.Unit() < T.Windows ? EEdge::Window : EEdge::Wall; };
			if (x == 0) V[0][y] = Win();
			if (x == W - 1) V[W][y] = Win();
			if (y == 0) U[x][0] = Win();
			if (y == D - 1) U[x][D] = Win();
		}
		if (f == 0) for (int i = 0; i < T.Doors && i < 4; ++i) { const int x = Out[i][0], y = Out[i][1], S = Out[i][2]; (S == 0 ? U[x][0] : S == 1 ? U[x][D] : S == 2 ? V[W][y] : V[0][y]) = T.bWide && i < 2 ? EEdge::Wide : EEdge::Door; const int C = At(x, y, 0); L.Passes.push_back({0, C}); L.FrontDoors.push_back(C); }
		// Inside walls: some space is open plan, then every room is joined to the rest, then a few extra doorways make loops.
		FUnion Sets(static_cast<int>(L.Cells.size()) + 1); struct FGap { int x, y; bool bV; int A, B; }; std::vector<FGap> Walls;
		for (int y = 0; y < D; ++y) for (int x = 0; x < W; ++x) for (int k = 0; k < 2; ++k)
		{
			const int X2 = x + (k == 0), Y2 = y + (k == 1); if (X2 >= W || Y2 >= D) continue;
			EEdge& E = k == 0 ? V[X2][y] : U[x][Y2]; const EUse A = Use(x, y, f), B = Use(X2, Y2, f);
			if (A == EUse::Lift || B == EUse::Lift) { E = EEdge::Wall; if (k == 1 && B == EUse::Lift) E = EEdge::Wide; continue; }
			if (A == EUse::Hole || B == EUse::Hole) { const bool bArrive = k == 1 && A == EUse::Hole && B == EUse::Room; E = (A == B || bArrive) ? EEdge::Open : EEdge::Rail; continue; }
			if (A == EUse::Stair || B == EUse::Stair) { E = EEdge::Open; continue; }   // the steps are solid, so they are their own wall
			E = R.Unit() < T.Open ? EEdge::Open : EEdge::Wall; const FGap G{k == 0 ? X2 : x, k == 0 ? y : Y2, k == 0, At(x, y, f), At(X2, Y2, f)};
			if (E == EEdge::Open) { Sets.Join(G.A, G.B); L.Passes.push_back({G.A, G.B}); } else Walls.push_back(G);
		}
		for (size_t i = Walls.size(); i > 1; --i) std::swap(Walls[i - 1], Walls[static_cast<size_t>(R.Below(static_cast<int>(i)))]);
		for (const FGap& G : Walls) if (Sets.Join(G.A, G.B) || R.Unit() < .18) { (G.bV ? V[G.x][G.y] : U[G.x][G.y]) = EEdge::Door; L.Passes.push_back({G.A, G.B}); }
		for (int y = 0; y < D; ++y) for (int x = 0; x <= W; ++x) Wall(L, (x - W / 2.) * Module, CY(y), Z, WallH, true, V[x][y], x == 0 || x == W);
		for (int x = 0; x < W; ++x) for (int y = 0; y <= D; ++y) { Wall(L, CX(x), (y - D / 2.) * Module, Z, WallH, false, U[x][y], y == 0 || y == D); if (U[x][y] == EEdge::Wide && y > 0 && y < D) L.Doors.back().Kind = EOpening::Lift; }
		if (f + 1 < Top) { const int C = StairCol(f), N = static_cast<int>(std::ceil(H / 30)); const double Tread = Run * Module / N, Y0 = (1 - D / 2.) * Module; for (int i = 0; i < N; ++i) L.Boxes.push_back({CX(C), Y0 + (i + .5) * Tread, Z + (i + 1) * H / N / 2, Module - 2 * WallThick, Tread, (i + 1) * H / N}); L.Passes.push_back({At(C, 0, f), At(C, Run + 1, f + 1)}); }
	}
	for (int f = 1; f <= F; ++f) for (int y = 0; y < D; ++y) for (int x = 0; x < W; ++x) { const EUse E = Use(x, y, f); if (E == EUse::Hole || (E == EUse::Lift && f < F)) continue; L.Boxes.push_back({CX(x), CY(y), f * H - WallThick / 2, Module, Module, WallThick}); }
	if (T.bRoof)
	{
		const double Z = F * H; for (double S : {-1., 1.}) { L.Boxes.push_back({0, S * (L.D / 2 - 5), Z + 50, L.W, 10, 100}); L.Boxes.push_back({S * (L.W / 2 - 5), 0, Z + 50, 10, L.D - 20, 100}); }
		const int C = StairCol(F - 1); const double In = C == 0 ? Module : (W - 1) * Module; L.Boxes.push_back({In - L.W / 2, (1 + Run / 2.) * Module - L.D / 2, Z + 50, 10, Run * Module, 100}); L.Boxes.push_back({CX(C), Module - L.D / 2, Z + 50, Module, 10, 100});
		for (int y = 0; y < D; ++y) for (int x = 0; x < W; ++x) { if (!At(x, y, F)) continue; if (x + 1 < W && At(x + 1, y, F)) L.Passes.push_back({At(x, y, F), At(x + 1, y, F)}); if (y + 1 < D && At(x, y + 1, F)) L.Passes.push_back({At(x, y, F), At(x, y + 1, F)}); }
	}
	if (T.bLift) { L.bLift = true; L.Lift = {CX(LX), CY(LY), 0, 0}; L.LiftStops = F; }
	// Loot: crates in different rooms first, spread over the floors; then single spots.
	std::vector<int> Free; for (int i = 0; i < static_cast<int>(L.Cells.size()); ++i) Free.push_back(i);
	for (size_t i = Free.size(); i > 1; --i) std::swap(Free[i - 1], Free[static_cast<size_t>(R.Below(static_cast<int>(i)))]);
	auto Local = [&](int i, double DX, double DY) { const FCell& C = L.Cells[static_cast<size_t>(Free[static_cast<size_t>(i) % Free.size()])]; return FSpot{CX(C.X) + DX, CY(C.Y) + DY, C.Floor * H, R.Below(4) * 90}; };
	for (int i = 0; i < T.Chests; ++i) L.Chests.push_back(Local(i, 120, 120));   // corner of the cell: never in a doorway
	for (int i = 0; i < T.Loot; ++i) { const int n = T.Chests + i, Round = n / static_cast<int>(Free.size()); L.Loot.push_back(Local(n, Round % 2 ? 110 : -110, Round % 4 < 2 ? -110 : 110)); }
	MergeBoxes(L.Boxes);
	return L;
}
/** Cells that can be reached on foot from outside. bSkip: pretend front door number Skip does not exist. */
inline std::vector<char> Reachable(const FLayout& L, int Skip = -1)
{
	std::vector<char> Seen(L.Cells.size() + 1, 0); std::queue<int> Q; Q.push(0); Seen[0] = 1; std::vector<std::vector<int>> N(Seen.size()); int Front = 0;
	for (const FPass& P : L.Passes) { if (P.A == 0 && Front++ == Skip) continue; N[static_cast<size_t>(P.A)].push_back(P.B); N[static_cast<size_t>(P.B)].push_back(P.A); }
	while (!Q.empty()) { const int A = Q.front(); Q.pop(); for (int B : N[static_cast<size_t>(A)]) if (!Seen[static_cast<size_t>(B)]) { Seen[static_cast<size_t>(B)] = 1; Q.push(B); } }
	return Seen;
}

struct FRect { double X0, Y0, X1, Y1; };
/** A large floor with holes, as rectangles that do not overlap. */
inline std::vector<FRect> CutHoles(FRect Whole, const std::vector<FRect>& Holes)
{
	std::vector<FRect> A = {Whole};
	for (const FRect& H : Holes) { std::vector<FRect> B; for (const FRect& R : A) { const double X0 = std::max(R.X0, H.X0), X1 = std::min(R.X1, H.X1), Y0 = std::max(R.Y0, H.Y0), Y1 = std::min(R.Y1, H.Y1); if (X0 >= X1 || Y0 >= Y1) { B.push_back(R); continue; } if (R.Y0 < Y0) B.push_back({R.X0, R.Y0, R.X1, Y0}); if (Y1 < R.Y1) B.push_back({R.X0, Y1, R.X1, R.Y1}); if (R.X0 < X0) B.push_back({R.X0, Y0, X0, Y1}); if (X1 < R.X1) B.push_back({X1, Y0, R.X1, Y1}); } A = B; }
	return A;
}

/** The underground, at one level below a flat ground at height 0. */
struct FTunnels { std::vector<FBox> Boxes; std::vector<FRect> GroundHoles; std::vector<FRect> Dry; std::vector<FSpot> Lights; };
constexpr double RampRun = 2400, RampWidth = 500;
inline FRect RampRect(const FTunnelEntrance& E)
{
	const FTunnelNode& N = TunnelNodes[E.Node]; const double W = RampWidth / 2, X = N.X + E.Offset, Y = N.Y + E.Offset;
	switch (E.Way) { case 0: return {N.X + N.W / 2, Y - W, N.X + N.W / 2 + RampRun, Y + W}; case 1: return {N.X - N.W / 2 - RampRun, Y - W, N.X - N.W / 2, Y + W}; case 2: return {X - W, N.Y + N.D / 2, X + W, N.Y + N.D / 2 + RampRun}; default: return {X - W, N.Y - N.D / 2 - RampRun, X + W, N.Y - N.D / 2}; }
}
inline FTunnels BuildTunnels()
{
	FTunnels T; const double Z = -TunnelDepth, H = TunnelHeight, S = 30; constexpr int Count = sizeof(TunnelNodes) / sizeof(TunnelNodes[0]);
	struct FGap { double At, Width; }; std::vector<FGap> Gaps[Count][4];
	auto Add = [&](double X0, double Y0, double X1, double Y1, double Z0, double Z1) { if (X1 - X0 > 1 && Y1 - Y0 > 1 && Z1 - Z0 > 1) T.Boxes.push_back({(X0 + X1) / 2, (Y0 + Y1) / 2, (Z0 + Z1) / 2, X1 - X0, Y1 - Y0, Z1 - Z0}); };
	for (const FTunnelLink& L : TunnelLinks)
	{
		const FTunnelNode *A = &TunnelNodes[L.A], *B = &TunnelNodes[L.B]; int a = L.A, b = L.B; const bool bX = A->Y == B->Y; if (bX ? A->X > B->X : A->Y > B->Y) { std::swap(A, B); std::swap(a, b); }
		Gaps[a][bX ? 0 : 2].push_back({bX ? A->Y : A->X, L.Width}); Gaps[b][bX ? 1 : 3].push_back({bX ? A->Y : A->X, L.Width});
		const double W = L.Width / 2; const FRect R = bX ? FRect{A->X + A->W / 2, A->Y - W, B->X - B->W / 2, A->Y + W} : FRect{A->X - W, A->Y + A->D / 2, A->X + W, B->Y - B->D / 2}; T.Dry.push_back(R);
		Add(R.X0, R.Y0, R.X1, R.Y1, Z - S, Z); Add(R.X0, R.Y0, R.X1, R.Y1, Z + H, Z + H + S);
		if (bX) { Add(R.X0, R.Y0 - S, R.X1, R.Y0, Z - S, Z + H + S); Add(R.X0, R.Y1, R.X1, R.Y1 + S, Z - S, Z + H + S); } else { Add(R.X0 - S, R.Y0, R.X0, R.Y1, Z - S, Z + H + S); Add(R.X1, R.Y0, R.X1 + S, R.Y1, Z - S, Z + H + S); }
		const double Len = bX ? R.X1 - R.X0 : R.Y1 - R.Y0; for (double d = 750; d < Len; d += 1500) T.Lights.push_back(bX ? FSpot{R.X0 + d, A->Y, Z + H - 40, 0} : FSpot{A->X, R.Y0 + d, Z + H - 40, 90});
	}
	for (const FTunnelEntrance& E : TunnelEntrances)
	{
		const FTunnelNode& N = TunnelNodes[E.Node]; Gaps[E.Node][E.Way].push_back({(E.Way < 2 ? N.Y : N.X) + E.Offset, RampWidth}); const FRect R = RampRect(E); T.GroundHoles.push_back(R); T.Dry.push_back(R); const int Steps = static_cast<int>(TunnelDepth / 30); const double Tread = RampRun / Steps;
		for (int i = 0; i < Steps; ++i) { const double D0 = i * Tread, D1 = D0 + Tread, Up = Z + (i + 1) * TunnelDepth / Steps; switch (E.Way) { case 0: Add(R.X0 + D0, R.Y0, R.X0 + D1, R.Y1, Z - S, Up); break; case 1: Add(R.X1 - D1, R.Y0, R.X1 - D0, R.Y1, Z - S, Up); break; case 2: Add(R.X0, R.Y0 + D0, R.X1, R.Y0 + D1, Z - S, Up); break; default: Add(R.X0, R.Y1 - D1, R.X1, R.Y1 - D0, Z - S, Up); } }
		if (E.Way < 2) { Add(R.X0, R.Y0 - S, R.X1, R.Y0, Z - S, 100); Add(R.X0, R.Y1, R.X1, R.Y1 + S, Z - S, 100); } else { Add(R.X0 - S, R.Y0, R.X0, R.Y1, Z - S, 100); Add(R.X1, R.Y0, R.X1 + S, R.Y1, Z - S, 100); }
	}
	for (int i = 0; i < Count; ++i)
	{
		const FTunnelNode& N = TunnelNodes[i]; const FRect R{N.X - N.W / 2, N.Y - N.D / 2, N.X + N.W / 2, N.Y + N.D / 2}; T.Dry.push_back(R); Add(R.X0, R.Y0, R.X1, R.Y1, Z - S, Z); Add(R.X0, R.Y0, R.X1, R.Y1, Z + H, Z + H + S); T.Lights.push_back({N.X, N.Y, Z + H - 40, 0});
		for (int W = 0; W < 4; ++W)
		{
			const bool bX = W < 2; const double P = W == 0 ? R.X1 : W == 1 ? R.X0 - S : W == 2 ? R.Y1 : R.Y0 - S; double From = bX ? R.Y0 : R.X0; const double To = bX ? R.Y1 : R.X1;
			auto Piece = [&](double A, double B, double Z0) { if (bX) Add(P, A, P + S, B, Z0, Z + H + S); else Add(A, P, B, P + S, Z0, Z + H + S); };
			std::sort(Gaps[i][W].begin(), Gaps[i][W].end(), [](const FGap& a, const FGap& b) { return a.At < b.At; }); for (const FGap& G : Gaps[i][W]) { Piece(From, G.At - G.Width / 2, Z - S); From = G.At + G.Width / 2; } Piece(From, To, Z - S);
		}
		if (N.W >= 4000) for (double X = R.X0 + 600; X < R.X1 - 300; X += 1200) if (std::fabs(X - N.X) > 500 && std::fabs(X - N.X - 2000) > 350) for (double Y : {-500., 500.}) Add(X - 40, N.Y + Y - 40, X + 40, N.Y + Y + 40, Z, Z + H);   // platform pillars
	}
	return T;
}
}
