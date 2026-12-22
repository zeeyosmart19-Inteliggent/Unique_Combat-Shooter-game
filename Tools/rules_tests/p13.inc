// Phase 13 tests. Included by main.cpp.
#include "Rules/MatchFlow.h"
static void Flow13() {
	FMatchConfig C; C.MinPlayers = 10; C.MaxPlayers = 20; C.FillTimeoutSec = 60; FMatchFlow F(C, 7); OK(F.S.Flow == EMatchFlow::WaitingForPlayers && F.CanJoin());
	F.Tick(0, 3, 3); F.Tick(30, 5, 5); OK(F.S.Flow == EMatchFlow::WaitingForPlayers); F.Tick(61, 12, 12); OK(F.S.Flow == EMatchFlow::Countdown && F.CanJoin());
	F.Tick(70, 6, 6); OK(F.S.Flow == EMatchFlow::WaitingForPlayers);   // too many left
	F.Tick(80, 20, 20); OK(F.S.Flow == EMatchFlow::Countdown);   // full lobby starts at once
	F.Tick(96, 20, 20); OK(F.S.Flow == EMatchFlow::Deployment && F.CanJoin()); F.Tick(120, 20, 20); OK(F.S.Flow == EMatchFlow::Deployment);
	F.Tick(96 + 91, 20, 20); OK(F.S.Flow == EMatchFlow::InProgress && !F.CanJoin());   // late join only in the lobby and during deployment
	F.Tick(300, 20, 1); OK(F.S.Flow == EMatchFlow::EndingCountdown); F.Tick(311, 20, 1); OK(F.S.Flow == EMatchFlow::PostMatch); F.Tick(332, 20, 1); OK(F.S.Flow == EMatchFlow::ReturnToLobby);
	std::vector<EMatchFlow> Order; for (auto& T : F.Timeline) Order.push_back(T.first); OK(Order.front() == EMatchFlow::WaitingForPlayers && Order.back() == EMatchFlow::ReturnToLobby && F.Timeline.size() >= 9);
	FMatchFlow Q(C, 1); Q.Tick(0, 12, 12); OK(Q.QaForce(EMatchFlow::InProgress, 1) && Q.S.Flow == EMatchFlow::InProgress && !Q.QaForce((EMatchFlow)99, 1));
	FMatchFlow K(C, 1); K.Tick(0, 20, 20); OK(K.S.Flow == EMatchFlow::Countdown && K.QaSkip(1) && K.Tick(1, 20, 20) && K.S.Flow == EMatchFlow::Deployment);
	// 100 simulated connections joining over 90 s, some leaving
	FMatchConfig Big; FMatchFlow B(Big, 3); std::mt19937 G(5); int Conn = 0; for (int t = 0; t < 400; ++t) { if (t < 100 && Conn < 100) Conn += 1 + (G() % 2); Conn = std::min(Conn, 100); B.Tick(t, Conn, Conn); } OK(B.S.Flow >= EMatchFlow::Deployment && B.S.Total == 100);
}
static void Zone13() {
	int Fail = 0, Unreach = 0, NoPlan = 0; double OffSum = 0; int N = 0; auto Land = [](double X, double Y) { return std::hypot(X, Y) < 700000 && !(std::hypot(X - 150000, Y + 80000) < 90000) && !(std::fabs(X + 250000) < 60000 && Y > 0); };   // an island with a lake and a gorge
	for (int M = 0; M < 1000; ++M) {
		FSeedRng R(10000 + M); std::vector<FZoneState> Z; if (!PlanZones(R, 0, 0, 800000, 0, 0.6, Land, Z)) { ++NoPlan; continue; }
		double PX = 0, PY = 0, PR = 800000, PEnd = 0; if (Z.size() != 8) ++Fail;
		for (size_t P = 0; P < Z.size(); ++P) { const FZoneState& C = Z[P];
			if (std::hypot(C.ToX - PX, C.ToY - PY) + C.ToR > PR + 1e-6 || C.ToR >= PR || C.ShrinkEnd <= C.ShrinkStart || C.ShrinkStart < PEnd || C.Phase != (int)P || C.Dps != ZoneTable()[P].Dps) ++Fail;
			if (P == 0) { OffSum += std::hypot(C.ToX, C.ToY) / (PR - C.ToR); ++N; } PX = C.ToX; PY = C.ToY; PR = C.ToR; PEnd = C.ShrinkEnd; }
		if (!Land(Z.back().ToX, Z.back().ToY)) ++Unreach;
	}
	OK(Fail == 0 && Unreach == 0 && NoPlan == 0); std::printf("  zone: 1000 matches planned, nesting errors %d, final circle off reachable ground %d, no plan %d, first-circle centre mean at %.2f of its room (edge bias)\n", Fail, Unreach, NoPlan, OffSum / N); OK(OffSum / N > 0.6);
	{ FSeedRng A(77), B(77); std::vector<FZoneState> X, Y; PlanZones(A, 0, 0, 800000, 0, 0.6, Land, X); PlanZones(B, 0, 0, 800000, 0, 0.6, Land, Y); OK(X.size() == 8 && X.back().ToX == Y.back().ToX && X[3].ToY == Y[3].ToY); }   // same seed, same zones
	OK(ZoneTable().size() == 8 && ZoneTable().front().Dps == 1 && ZoneTable().back().Dps == 10);
	FZoneState Z; Z.FromX = Z.ToX = 0; Z.FromR = 1000; Z.ToR = 500; Z.ShrinkStart = 10; Z.ShrinkEnd = 20; double X, Y, R; ZoneAt(Z, 0, X, Y, R); OK(R == 1000); ZoneAt(Z, 15, X, Y, R); OK(Near(R, 750)); ZoneAt(Z, 99, X, Y, R); OK(R == 500);
	OK(!OutsideZone(Z, 20, 499, 0) && OutsideZone(Z, 20, 501, 0) && !OutsideZone(Z, 10, 999, 0) && OutsideZone(Z, 10, 1001, 0));   // boundary exact at both ends of the shrink
	Z.Dps = 2; double Left; OK(Near(ZoneTickDamage(Z, 30, 1, 400, 0, false, 0, Left), 0)); OK(Near(ZoneTickDamage(Z, 30, 1, 800, 0, false, 0, Left), 2)); OK(Near(ZoneTickDamage(Z, 30, 1, 800, 0, false, 10, Left), 0) && Near(Left, 8)); OK(Near(ZoneTickDamage(Z, 30, 1, 800, 0, true, 10, Left), 2) && Near(Left, 10));
	OK(Near(ZoneTickDamage(Z, 30, 1, 800, 0, false, 0, Left) , 2));
	// a player steps out between two ticks: half a tick of damage, not none and not a full tick
	FZoneState E = Z; E.ShrinkStart = 0; E.ShrinkEnd = 0.001; OK(Near(ZoneTickDamage(E, 5, 1, 499, 0, false, 0, Left), 0));
	auto Nowhere = [](double, double) { return false; }; FSeedRng R2(1); std::vector<FZoneState> Z2; OK(!PlanZones(R2, 0, 0, 1000, 0, 0, Nowhere, Z2));   // no valid ground at all is reported, not hidden
}
static void Barge13() {
	int Bad = 0; for (int i = 0; i < 200; ++i) { FSeedRng R(i); const FBargeRoute B = RandomRoute(R, 400000); if (std::hypot(B.AX, B.AY) > 400001 || std::hypot(B.BX, B.BY) > 400001 || B.Length() < 300000 || B.Altitude != 150000) ++Bad; double X, Y, Z; BargeAt(B, 100, 100, X, Y, Z); if (std::hypot(X - B.AX, Y - B.AY) > 1e-6) ++Bad; BargeAt(B, 100, 100 + B.Duration() / 2, X, Y, Z); if (std::hypot(X - (B.AX + B.BX) / 2, Y - (B.AY + B.BY) / 2) > 1e-3) ++Bad; BargeAt(B, 100, 1e9, X, Y, Z); if (std::hypot(X - B.BX, Y - B.BY) > 1e-6) ++Bad; }
	OK(Bad == 0); FSeedRng R(4); const FBargeRoute B = RandomRoute(R, 400000); OK(B.SpeedCmS == 1500 && Near(B.Duration(), B.Length() / 1500, 1e-6));
	std::vector<FJumper> P; for (int i = 0; i < 100; ++i) P.push_back({i, i / 4, i % 3 == 0 ? 10.0 + i * 0.1 : -1.0, false});   // squads of 4; a third choose a jump time
	ResolveJumps(P, 5, 1000); int Out = 0; for (auto& J : P) Out += J.bOut; OK(Out == 0); ResolveJumps(P, 12, 1000); Out = 0; for (auto& J : P) Out += J.bOut; OK(Out > 7 && Out < 100); ResolveJumps(P, 30, 1000); Out = 0; for (auto& J : P) Out += J.bOut; OK(Out == 100);   // squads of four with one chooser: the other three follow 1.5 s later   // squad members follow
	ResolveJumps(P, 1000, 1000); Out = 0; for (auto& J : P) Out += J.bOut; OK(Out == 100);   // everyone is ejected at the end of the route
	std::printf("  barge test: 100 players, all out by route end; route sample %.1f km long, %.0f s\n", B.Length() / 100000, B.Duration());
}
static void Events13() {
	FEventScheduler S; S.Rows = DefaultEvents(); OK(S.Due(0, 100).empty() && S.Due(1, 5).empty() && S.Due(1, 10).size() == 1 && S.Due(1, 10).empty() && S.Due(1, 25).size() == 1);
	OK(S.Due(4, 0).size() == 2);   // the phase 3 drop and the phase 4 vault; nothing fires twice
	OK(S.Due(4, 0).empty() && S.Due(9, 0).size() == 1);   // missed rows still fire once when the phase has passed
	auto Land = [](double X, double Y) { return std::hypot(X - 3000, Y) > 2000; }; int Ok = 0; for (int i = 0; i < 500; ++i) { FSeedRng R(i); double X, Y; if (PickDropSite(R, 3000, 0, 8000, Land, X, Y) && Land(X, Y) && std::hypot(X - 3000, Y) <= 8000) ++Ok; } OK(Ok == 500);
	FSeedRng R(1); double X, Y; OK(!PickDropSite(R, 0, 0, 1000, [](double, double) { return false; }, X, Y));
}
static void Done13() {
	std::vector<FCompetitor> A = {{0, false, 5, 100}, {1, true, 9, -1}, {2, false, 2, 50}}; OK(DecideWinner(A) == 1); A[2].bAlive = true; OK(DecideWinner(A) == -1);
	std::vector<FCompetitor> B = {{0, false, 5, 100}, {1, false, 9, 100}, {2, false, 2, 50}}; OK(DecideWinner(B) == 1);   // same instant: who dealt damage last
	std::vector<FCompetitor> C = {{0, false, 5, 100}, {1, false, 9, 120}}; OK(DecideWinner(C) == 1);   // later elimination wins
	std::vector<FResultRow> Rows = {{"b", 2, 1, 300}, {"a", 1, 5, 600}}; const std::string Key = "server-key-for-tests", Sig = SignResult(Key, "match-1", Rows);
	OK(VerifyResult(Key, "match-1", Rows, Sig) && !VerifyResult(Key, "match-2", Rows, Sig) && !VerifyResult("other-key", "match-1", Rows, Sig) && !VerifyResult(Key, "match-1", Rows, ""));
	auto Rows2 = Rows; Rows2[0].Placement = 1; OK(!VerifyResult(Key, "match-1", Rows2, Sig)); std::reverse(Rows.begin(), Rows.end()); OK(VerifyResult(Key, "match-1", Rows, Sig));   // order does not matter
	OK(ResultIdempotencyKey("m", Rows) == ResultIdempotencyKey("m", Rows) && ResultIdempotencyKey("m", Rows) != ResultIdempotencyKey("m2", Rows) && ResultIdempotencyKey("m", Rows).size() == 32);
	OK(RetryDelay(0) == 1 && RetryDelay(3) == 8 && RetryDelay(20) == 30 && !ShouldSpill(7) && ShouldSpill(8));
	const std::string T = MakeReconnectToken(Key, "m1", "p1", 500); OK(CheckReconnectToken(Key, "m1", "p1", T, 400) && !CheckReconnectToken(Key, "m1", "p1", T, 501) && !CheckReconnectToken(Key, "m2", "p1", T, 400) && !CheckReconnectToken(Key, "m1", "p2", T, 400) && !CheckReconnectToken("x", "m1", "p1", T, 400) && !CheckReconnectToken(Key, "m1", "p1", "", 0) && !CheckReconnectToken(Key, "m1", "p1", "a|b|c|d", 0));
	std::string Tampered = MakeReconnectToken(Key, "m1", "p1", 500); Tampered[Tampered.find("500")] = '9'; OK(!CheckReconnectToken(Key, "m1", "p1", Tampered, 400));
	FDisconnect D; D.At = 100; OK(ReconnectWindowOpen(D, 220) && !ReconnectWindowOpen(D, 221) && ShouldForfeit(D, 221) && !ShouldForfeit(D, 220)); D.bGone = true; OK(!ShouldForfeit(D, 999)); OK(HeartbeatLost(0, 16) && !HeartbeatLost(0, 14));
}
static void Phase13() { Flow13(); Zone13(); Barge13(); Events13(); Done13(); }
