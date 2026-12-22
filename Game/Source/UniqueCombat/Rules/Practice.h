// UNIQUE COMBAT - Phase 17.4. Practice range maths: DPS meter, time to kill, aim trainer scores, local records. No server, no network, no progression.
// AUTHORITY ROLE: CLIENT or standalone only. Needs no other header, so the practice range builds without the online module.
#pragma once
#include <algorithm>
#include <cstdint>
#include <deque>
#include <string>
#include <vector>
namespace UCRules {
struct FDpsMeter
{
	std::deque<std::pair<double, double>> Hits; double Window = 5, TotalDamage = 0; int Shots = 0, HitCount = 0;
	void Shot() { ++Shots; }
	void Hit(double Now, double Damage) { Hits.push_back({Now, Damage}); TotalDamage += Damage; ++HitCount; }
	/** Damage per second over the last Window seconds (or over the span of the hits when they are fewer than that). */
	double Dps(double Now) { while (!Hits.empty() && Now - Hits.front().first > Window) Hits.pop_front(); double Sum = 0; for (const auto& H : Hits) Sum += H.second; return Sum / Window; }
	double Accuracy() const { return Shots ? (double)HitCount / Shots : 0; }
};
struct FTtkTracker
{
	double FirstHit = -1; std::vector<double> Kills;
	void Hit(double Now) { if (FirstHit < 0) FirstHit = Now; }
	void Kill(double Now) { if (FirstHit >= 0) Kills.push_back(Now - FirstHit); FirstHit = -1; }
	void Reset() { FirstHit = -1; }
	double Average() const { double S = 0; for (double K : Kills) S += K; return Kills.empty() ? 0 : S / Kills.size(); }
	double Best() const { return Kills.empty() ? 0 : *std::min_element(Kills.begin(), Kills.end()); }
};
/** Aim trainer: 100 per hit, a speed bonus for fast hits (up to 50), minus 25 per miss, never below zero. */
struct FAimScore
{
	int Hits = 0, Misses = 0; double Bonus = 0;
	void Hit(double ReactionSeconds) { ++Hits; Bonus += std::max(0.0, 50.0 * (1.0 - ReactionSeconds / 1.5)); }
	void Miss() { ++Misses; }
	int Score() const { return (int)std::max(0.0, Hits * 100.0 + Bonus - Misses * 25.0); }
};
/** Local record per scenario. The text form is what gets saved to disk or synced when signed in; a damaged entry is ignored. */
struct FRecords
{
	std::vector<std::pair<std::string, int>> Best;
	bool Submit(const std::string& Scenario, int Score) { for (auto& B : Best) if (B.first == Scenario) { if (Score <= B.second) return false; B.second = Score; return true; } Best.push_back({Scenario, Score}); return true; }
	int Get(const std::string& Scenario) const { for (const auto& B : Best) if (B.first == Scenario) return B.second; return 0; }
	std::string ToText() const { std::string S; for (const auto& B : Best) S += B.first + "=" + std::to_string(B.second) + ";"; return S; }
	void FromText(const std::string& T) { Best.clear(); size_t P = 0; while (P < T.size()) { const size_t E = T.find(';', P); const std::string Part = T.substr(P, E == std::string::npos ? std::string::npos : E - P); P = E == std::string::npos ? T.size() : E + 1; const size_t Q = Part.find('='); if (Q == std::string::npos || Q == 0) continue; try { size_t Used = 0; const int V = std::stoi(Part.substr(Q + 1), &Used); if (Used == Part.size() - Q - 1 && V >= 0) Best.push_back({Part.substr(0, Q), V}); } catch (...) {} } }
};
}
