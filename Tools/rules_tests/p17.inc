// Phase 17 tests: mode configs, team wipe and placement, party packing, Team Battle (including a 16v16 simulation), autobalance, practice maths.
#include "Rules/Modes.h"
#include "Rules/Practice.h"
static void Modes17() {
	FModeRegistry Reg; OK(Reg.Load(LaunchModes()).empty() && Reg.Count() == 6);
	OK(Reg.Get("duo")->TeamSize == 2 && 100 / Reg.Get("duo")->TeamSize == 50 && 100 / Reg.Get("squad")->TeamSize == 25 && !Reg.Get("solo")->bFriendlyFire && !Reg.Get("squad")->bFriendlyFire);
	OK(Reg.CanQueue("solo") && Reg.CanQueue("teambattle") && !Reg.CanQueue("practice") && !Reg.CanQueue("custom") && !Reg.CanQueue("nope"));
	Reg.SetEnabled("duo", false); OK(!Reg.CanQueue("duo") && Reg.CanQueue("squad")); Reg.SetEnabled("duo", true); OK(Reg.CanQueue("duo"));
	FModeConfig B = *Reg.Get("solo");
	B.Id = ""; OK(!ValidateMode(B).empty()); B = *Reg.Get("solo"); B.PlayerCap = 101; OK(!ValidateMode(B).empty()); B = *Reg.Get("solo"); B.TeamSize = 3; OK(!ValidateMode(B).empty());   // 100 is not a multiple of 3
	B = *Reg.Get("solo"); B.LootMultiplier = 9; OK(!ValidateMode(B).empty()); B = *Reg.Get("solo"); B.RespawnSeconds = 5; OK(!ValidateMode(B).empty()); B = *Reg.Get("teambattle"); B.TimeLimit = 0; OK(!ValidateMode(B).empty());
	B = *Reg.Get("custom"); B.bRewards = true; OK(!ValidateMode(B).empty()); B = *Reg.Get("practice"); B.bRewards = true; OK(!ValidateMode(B).empty()); B = *Reg.Get("solo"); B.Version = 0; OK(!ValidateMode(B).empty());
	FModeRegistry Reg2; std::vector<FModeConfig> In = LaunchModes(); In[0].PlayerCap = 0; In.push_back(In[1]); const auto Bad = Reg2.Load(In); OK(Bad.size() == 2 && Reg2.Count() == 5);   // invalid and duplicate ids rejected
	// wipe detection and placement
	FTeamBoard T; T.Setup({{1, 2}, {3, 4}, {5, 6}, {7, 8}});
	OK(T.AliveTeams() == 4 && T.Eliminate(1) == -1 && T.AliveTeams() == 4 && T.Eliminate(1) == -1);   // second elimination of the same player does nothing
	OK(T.Eliminate(2) == 0 && T.PlacementOf(0) == 4 && T.AliveTeams() == 3); OK(T.Eliminate(3) == -1 && T.Eliminate(4) == 1 && T.PlacementOf(1) == 3);
	OK(T.Eliminate(5) == -1 && T.Winner() == -1); OK(T.Eliminate(6) == 2 && T.PlacementOf(2) == 2 && T.Winner() == 3 && T.PlacementOf(3) == 1);
	FTeamBoard Solo; std::vector<std::vector<int>> S; for (int I = 0; I < 100; ++I) S.push_back({I}); Solo.Setup(S); for (int I = 0; I < 99; ++I) Solo.Eliminate(I); OK(Solo.Winner() == 99 && Solo.PlacementOf(99) == 1 && Solo.PlacementOf(0) == 100 && Solo.PlacementOf(98) == 2);
	FTeamBoard Sq; std::vector<std::vector<int>> Q; for (int I = 0; I < 25; ++I) Q.push_back({I * 4, I * 4 + 1, I * 4 + 2, I * 4 + 3}); Sq.Setup(Q); int Wipes = 0; for (int P = 0; P < 96; ++P) Wipes += Sq.Eliminate(P) >= 0; OK(Wipes == 24 && Sq.Winner() == 24);
	// party packing: never split, never over the team size, no bots (leftover room is simply left)
	{ auto Teams = FillTeams({2, 1, 1, 3, 1, 4, 2}, 4); int Players = 0; for (auto& Tm : Teams) { int Sum = 0; for (int P : Tm) Sum += P; OK(Sum <= 4); Players += Sum; } OK(Players == 14 && Teams.size() == 4); }
	OK(FillTeams({3, 3, 3}, 4).size() == 3); OK(FillTeams({5}, 4).empty()); OK(FillTeams({1, 1, 1, 1}, 2).size() == 2);
	// Team Battle
	const int None[3][2] = {{0, 0}, {0, 0}, {0, 0}}; FTeamBattle G; for (int I = 0; I < 5; ++I) G.Death(0); OK(G.Tickets[0] == 145 && G.Tickets[1] == 150);
	FCapturePoint C; C.Tick(10, 0, 1); OK(Near(C.Control, 100, 1e-9) && C.Owner == 1); FCapturePoint C2; C2.Tick(5, 2, 0); OK(Near(C2.Control, -62.5, 1e-9)); FCapturePoint C3; C3.Tick(100, 5, 0); OK(C3.Owner == 0); C3.Tick(1, 0, 0); OK(C3.Owner == 0);
	FCapturePoint C4; C4.Tick(3, 1, 0); const double Before = C4.Control; C4.Tick(10, 1, 1); OK(C4.Control == Before);   // contested: frozen
	FCapturePoint C5; C5.Tick(100, 0, 1); OK(C5.Owner == 1); C5.Tick(3, 1, 0); OK(C5.Owner == 1); C5.Tick(10, 1, 0); OK(C5.Owner == -1 || C5.Control < 100);   // an owner must be pushed back
	FCapturePoint C6; C6.Tick(2, 0, 1); C6.Tick(100, 0, 0); OK(C6.Control == 0 && C6.Owner == -1);   // unowned progress fades
	// 16v16 simulation: tickets drain only by deaths and by owned points; match always ends by tickets or time; no negative tickets
	std::printf("  Team Battle 16v16 simulation (500 matches):");
	int Wins[3] = {0, 0, 0}; double SumLen = 0, MinLen = 1e9, MaxLen = 0; unsigned Seed = 12345; auto Rnd = [&]() { Seed = Seed * 1664525u + 1013904223u; return (Seed >> 8) / 16777216.0; };
	for (int M = 0; M < 500; ++M) {
		FTeamBattle X; double Skew = 0.5 + (Rnd() - 0.5) * 0.2; int Present[3][2];   // team strength differs by up to +-10%
		while (!X.bOver) { for (int Pt = 0; Pt < 3; ++Pt) { Present[Pt][0] = (int)(Rnd() * 4); Present[Pt][1] = (int)(Rnd() * 4); } X.Tick(1.0, Present);
			for (int D = 0; D < 32; ++D) if (Rnd() < 0.0075) X.Death(Rnd() < Skew ? 1 : 0); }   // 32 players, one death about every 130 s each
		OK(X.Tickets[0] >= 0 && X.Tickets[1] >= 0 && X.Tickets[0] <= 150 && X.Tickets[1] <= 150); OK(X.Elapsed <= 900 + 1.0); ++Wins[X.WinnerTeam + 1]; SumLen += X.Elapsed; MinLen = std::min(MinLen, X.Elapsed); MaxLen = std::max(MaxLen, X.Elapsed);
	}
	std::printf(" team0 %d, team1 %d, draws %d, length avg %.0fs min %.0fs max %.0fs\n", Wins[1], Wins[2], Wins[0], SumLen / 500, MinLen, MaxLen);
	OK(Wins[0] < 60 && MaxLen <= 901 && SumLen / 500 > 120);
	FTeamBattle Ti; Ti.Tickets[0] = Ti.Tickets[1] = 10; Ti.Elapsed = 899.5; Ti.Points[0].Owner = 1; Ti.Points[0].Control = 100; Ti.Tick(1.0, None); OK(Ti.bOver && Ti.WinnerTeam == 1);   // time up: more tickets win, then more points
	FTeamBattle Dr; Dr.Elapsed = 899.5; Dr.Tick(1.0, None); OK(Dr.bOver && Dr.WinnerTeam == -1);
	FTeamBattle Zero; Zero.Tickets[1] = 1; Zero.Death(1); OK(Zero.bOver && Zero.WinnerTeam == 0); Zero.Death(0); OK(Zero.Tickets[0] == 150);   // nothing changes after the end
	FRespawn R; R.DiedAt = 100; OK(!R.CanSpawn(105.9) && R.CanSpawn(106) && R.Protected(107, false) && !R.Protected(107, true) && !R.Protected(109.1, false) && !R.Protected(105, false));
	// autobalance
	std::vector<int> Mmr, T0, T1; for (int I = 0; I < 32; ++I) Mmr.push_back(800 + I * 37 % 1100); Autobalance(Mmr, T0, T1); long S0 = 0, S1 = 0; for (int I : T0) S0 += Mmr[I]; for (int I : T1) S1 += Mmr[I];
	OK(T0.size() == 16 && T1.size() == 16 && std::labs(S0 - S1) <= 300); std::printf("  autobalance: team totals %ld vs %ld\n", S0, S1);
	{ std::set<int> All(T0.begin(), T0.end()); All.insert(T1.begin(), T1.end()); OK(All.size() == 32); }
	Autobalance({1000, 1000, 1000}, T0, T1); OK(T0.size() + T1.size() == 3);
	OK(LateJoinTeam(15, 16, 5000, 100) == 0 && LateJoinTeam(16, 16, 5000, 4000) == 1 && LateJoinTeam(16, 16, 4000, 4000) == 0); OK(MvpScore(5, 2, 1, 1) == 5 * 100 + 100 + 150 + 75);
}
static void Practice17() {
	FDpsMeter D; D.Shot(); D.Shot(); D.Hit(0, 20); D.Hit(1, 30); OK(Near(D.Dps(2), 10, 1e-9) && Near(D.Accuracy(), 1.0, 1e-9)); OK(Near(D.Dps(5.5), 6, 1e-9) && D.Dps(100) == 0); D.Shot(); D.Shot(); OK(Near(D.Accuracy(), 0.5, 1e-9));
	FTtkTracker K; K.Hit(10); K.Hit(10.2); K.Kill(11.5); K.Kill(20); K.Hit(30); K.Kill(30.5); OK(K.Kills.size() == 2 && Near(K.Average(), 1.0, 1e-9) && Near(K.Best(), 0.5, 1e-9)); K.Hit(40); K.Reset(); K.Kill(50); OK(K.Kills.size() == 2);
	FAimScore A; A.Hit(0); A.Hit(1.5); A.Miss(); OK(A.Score() == 200 + 50 - 25); FAimScore Z; Z.Miss(); Z.Miss(); OK(Z.Score() == 0);
	FRecords R; OK(R.Submit("flick", 500) && !R.Submit("flick", 400) && R.Submit("flick", 600) && R.Submit("track", 10) && R.Get("flick") == 600 && R.Get("none") == 0);
	FRecords L; L.FromText(R.ToText() + "bad;x=-4;y=3x;=5;"); OK(L.Best.size() == 2 && L.Get("flick") == 600 && L.Get("track") == 10);
}
static void Phase17() { Modes17(); Practice17(); }
