// Phase 14 tests. Included by main.cpp.
#include "Rules/NetPlan.h"
static void Relevancy14() {
	FRelevancyGrid G; std::mt19937 R(8); auto U = [&](double A, double B) { return A + (B - A) * (R() / 4294967295.0); };
	int Id = 1; for (int i = 0; i < 100; ++i) G.Add({Id++, ENetClass::Pawn, U(-400000, 400000), U(-400000, 400000)});
	for (int i = 0; i < 3000; ++i) G.Add({Id++, ENetClass::Loot, U(-400000, 400000), U(-400000, 400000)});
	for (int i = 0; i < 20; ++i) G.Add({Id++, ENetClass::Vehicle, U(-400000, 400000), U(-400000, 400000)});
	G.Add({Id++, ENetClass::GameState, 0, 0}); G.Add({Id++, ENetClass::BuildState, 0, 0});
	size_t Total = 0, Q = 0; bool Same = true; for (int v = 0; v < 100; ++v) { const double X = U(-400000, 400000), Y = U(-400000, 400000); const auto A = G.Query(X, Y), B = G.QueryBrute(X, Y); Same &= A == B; Total += A.size(); ++Q; }
	OK(Same); std::printf("  relevancy: 3122 actors, mean %.1f relevant per viewer (grid == brute force on 100 viewers)\n", (double)Total / Q); OK((double)Total / Q < 200);
	G.Move(1, 0, 0); G.Add({999999, ENetClass::Loot, 100, 100}); auto In = G.Query(0, 0); OK(std::binary_search(In.begin(), In.end(), 1) && std::binary_search(In.begin(), In.end(), 999999)); G.SetDormant(999999, true); In = G.Query(0, 0); OK(!std::binary_search(In.begin(), In.end(), 999999)); G.Remove(999999); G.Remove(1); OK(G.Num() == 3122 - 1);
	G.Add({5000000, ENetClass::Loot, 5000, 0}); G.Add({5000001, ENetClass::Loot, 7000, 0}); In = G.Query(0, 0); OK(std::binary_search(In.begin(), In.end(), 5000000) && !std::binary_search(In.begin(), In.end(), 5000001));   // loot 60 m
	G.Add({5000002, ENetClass::Pawn, 14900, 0}); G.Add({5000003, ENetClass::Pawn, 15100, 0}); G.Add({5000004, ENetClass::Vehicle, 24900, 0}); G.Add({5000005, ENetClass::Vehicle, 25100, 0}); In = G.Query(0, 0);
	OK(std::binary_search(In.begin(), In.end(), 5000002) && !std::binary_search(In.begin(), In.end(), 5000003) && std::binary_search(In.begin(), In.end(), 5000004) && !std::binary_search(In.begin(), In.end(), 5000005));   // pawns 150 m, vehicles 250 m
	In = G.Query(0, 0, [](const FNetActor& A) { return A.Class == ENetClass::Pawn; }); OK(!std::binary_search(In.begin(), In.end(), 5000002));   // occlusion hook drops hidden pawns
	OK(UpdateHz(ENetClass::Pawn, 3000) == 30 && UpdateHz(ENetClass::Pawn, 9000) == 10 && UpdateHz(ENetClass::Loot, 0) == 2 && UpdateHz(ENetClass::BuildState, 0) == 1);
	OK(AdaptiveScale(30, 0, 1) == 1 && AdaptiveScale(250, 5, 0.1) < 0.7 && AdaptiveScale(1e6, 100, 0) == 0.4 && AdaptiveScale(60, 0, 1) >= AdaptiveScale(200, 0, 1));
	OK(ScaledHz(ENetClass::Pawn, 9000, 0.4) == 10 && ScaledHz(ENetClass::Loot, 0, 0.4) == 1);
}
static void Quant14() {
	double Worst = 0, WorstA = 0; std::mt19937 R(1); for (int i = 0; i < 20000; ++i) { const double V = ((int)(R() % 1600000) - 800000) + (R() % 100) / 100.0; Worst = std::max(Worst, std::fabs(QuantizeCm(V) - V)); const double A = (R() % 3600000) / 10000.0 - 90; WorstA = std::max(WorstA, AngleError(DequantizeAngle(QuantizeAngle(A)), A)); }
	OK(Worst <= 0.5 + 1e-9 && WorstA < 0.0056); OK(QuantizeCm(1e12) == 8388607 && QuantizeCm(-1e12) == -8388607 && QuantizeAngle(-90) == QuantizeAngle(270) && QuantizeAngle(360) == 0 && QuantizeAngle(0) == 0);
	std::printf("  quantization: position error <= %.2f cm, angle error <= %.4f deg\n", Worst, WorstA);
}
// Remote smoothing under a network model: truth moves on a path, snapshots arrive 30 per second late by latency+jitter with some lost.
static double Remote14(double LatencyMs, double LossPct, double* MaxErr, double* ExtrapShare, bool bAdaptive = false) {
	std::mt19937 R(42); FRemoteBuffer B; if (bAdaptive) B.InterpDelay = AdaptiveInterpDelay(LatencyMs * 0.5 * 0.5 / 1000); struct P { double Arrive; FSnap S; }; std::vector<P> Wire; auto Truth = [](double T, double& X, double& Y, double& VX, double& VY) { X = 600 * T; Y = 400 * std::sin(T * 0.8); VX = 600; VY = 320 * std::cos(T * 0.8); };
	for (double T = 0; T < 20; T += 1.0 / 30) { if (R() % 10000 < LossPct * 100) continue; FSnap S; S.T = T; Truth(T, S.X, S.Y, S.VX, S.VY); const double Jit = (R() % 2000) / 1000.0 * (LatencyMs * 0.5); Wire.push_back({T + LatencyMs / 1000 + Jit / 1000, S}); }
	std::sort(Wire.begin(), Wire.end(), [](const P& A, const P& B2) { return A.Arrive < B2.Arrive; }); size_t Next = 0; double Sum = 0, Mx = 0; int N = 0, Ex = 0;
	for (double Now = 2; Now < 19; Now += 1.0 / 60) { while (Next < Wire.size() && Wire[Next].Arrive <= Now) B.Push(Wire[Next++].S); double X, Y; bool E; if (!B.Sample(Now - LatencyMs / 1000 + 0.0, X, Y, &E)) continue; double TX, TY, VX, VY; Truth(Now - LatencyMs / 1000 - B.InterpDelay, TX, TY, VX, VY); const double Err = std::hypot(X - TX, Y - TY); Sum += Err; Mx = std::max(Mx, Err); ++N; Ex += E; }
	*MaxErr = Mx; *ExtrapShare = (double)Ex / N; return Sum / N;
}
static void Remote14Test() {
	std::printf("  remote smoothing model (mean / worst error in cm vs the delayed truth, share of frames extrapolating):\n");
	double Worst = 0; for (double Lat : {30.0, 80.0, 150.0, 250.0}) for (double Loss : {0.0, 2.0, 5.0}) { double Mx, Ex; const double Mean = Remote14(Lat, Loss, &Mx, &Ex); std::printf("    %3.0f ms, %.0f%% loss: %.1f / %.1f cm, %.1f%% extrapolated\n", Lat, Loss, Mean, Mx, Ex * 100); Worst = std::max(Worst, Mx); OK(Mean < 60); }
	OK(Worst < 400); { double Mx, F, A; Remote14(250, 2, &Mx, &F); Remote14(250, 2, &Mx, &A, true); std::printf("    250 ms, 2%% loss with adaptive delay: %.1f%% extrapolated (fixed delay %.1f%%)\n", A * 100, F * 100); OK(A < F * 0.5); }
	FRemoteBuffer B; double X, Y; bool E; OK(!B.Sample(1, X, Y)); B.Push({0, 0, 0, 100, 0}); B.Push({0.1, 10, 0, 100, 0}); B.Push({0.05, 99, 0, 0, 0}); OK(B.Sample(0.15, X, Y, &E) && Near(X, 5) && !E);   // old snapshot ignored; midpoint blended
	OK(B.Sample(0.3, X, Y, &E) && E && Near(X, 20, 1e-6) && B.Sample(5.0, X, Y, &E) && Near(X, 10 + 100 * 0.25));   // extrapolation stops at 250 ms
}
static void Hash14() {
	std::vector<FHashEntry> A, B; for (int i = 0; i < 50; ++i) { A.push_back({i, 100 - i, 25, 1, 3}); B.push_back({i, 100 - i, 25, 1, 3}); }
	OK(StateHash(A) == StateHash(B)); auto C = B; C[17].Health -= 1; OK(StateHash(A) != StateHash(C)); C = B; C[3].Pieces += 1; OK(StateHash(A) != StateHash(C)); C = B; C[9].Alive = 0; OK(StateHash(A) != StateHash(C));
	std::reverse(B.begin(), B.end()); OK(StateHash(A) == StateHash(B) && StateHash(A).size() == 16);
	OK(!PositionDesync(0, 0, 250, 0, 0) && PositionDesync(0, 0, 400, 0, 0) && !PositionDesync(0, 0, 700, 0, 800) && PositionDesync(0, 0, 800, 0, 800));
}
static void Replay14() {
	FInputLog L; std::mt19937 R(9); for (uint32_t s = 0; s < 3600; ++s) L.Record({s, (int8_t)((int)(R() % 3) - 1), (int8_t)((int)(R() % 3) - 1), (uint16_t)(s * 17), (uint8_t)(R() % 2)});
	FSimPlayer A; for (auto& F : L.Frames) StepSim(A, F); FInputLog Back; OK(FInputLog::Parse(L.Serialize(), Back) && Back.Frames.size() == 3600); FSimPlayer B; for (auto& F : Back.Frames) StepSim(B, F); OK(A.X == B.X && A.Y == B.Y);   // bit-identical replay
	OK(!FInputLog::Parse("1,2,0,0,0\n", Back) && !FInputLog::Parse("garbage\n", Back) && !FInputLog::Parse("1,0,0,0,0", Back) && !FInputLog::Parse("1,0,0,70000,0\n", Back));
}
static void Metrics14() {
	FMetricsText M; M.Gauge("uc_players", 87, "Connected players"); M.Counter("uc_hits_total", 1234, "Hits applied", "weapon=\"rifle\""); M.Counter("uc_hits_total", 5, "", "weapon=\"smg\""); M.Gauge("uc_tick_ms", 6.5);
	const std::string T = M.Render(); OK(T.find("# TYPE uc_players gauge\nuc_players 87\n") != std::string::npos && T.find("uc_hits_total{weapon=\"rifle\"} 1234") != std::string::npos && T.find("uc_hits_total{weapon=\"smg\"} 5") != std::string::npos && T.find("uc_tick_ms 6.5") != std::string::npos);
	OK(T.find("# HELP uc_hits_total") == T.rfind("# HELP uc_hits_total"));   // help appears once
}
static void Phase14() { Relevancy14(); Quant14(); Remote14Test(); Hash14(); Replay14(); Metrics14(); }
