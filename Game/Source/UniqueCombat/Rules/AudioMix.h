// UNIQUE COMBAT - Phase 21. Audio rules: voice budget with priorities, ducking, distance gain and occlusion, adaptive music state machine, surface sound map, loudness maths.
// AUTHORITY ROLE: CLIENT only. Audio never changes gameplay; the server never waits for it.
#pragma once
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <map>
#include <string>
#include <vector>
namespace UCRules {
enum class EAudioClass : uint8_t { UI, Music, OwnWeapon, Footstep, EnemyWeapon, Explosion, Voice, Ambience, Impact };
/** Higher wins when the voice budget is full. Own weapon and UI never lose a voice to ambience. */
inline int AudioPriority(EAudioClass C) { switch (C) { case EAudioClass::UI: return 100; case EAudioClass::OwnWeapon: return 90; case EAudioClass::Voice: return 85; case EAudioClass::Explosion: return 70; case EAudioClass::EnemyWeapon: return 60; case EAudioClass::Impact: return 50; case EAudioClass::Footstep: return 40; case EAudioClass::Music: return 35; case EAudioClass::Ambience: return 10; } return 0; }
inline int VoiceBudget(bool bMobile) { return bMobile ? 32 : 64; }
struct FVoice { int Id = 0; EAudioClass Class = EAudioClass::Impact; double Loudness = 1; double Distance = 0; double Age = 0; };
/** Which voice to drop when a new one wants in: the lowest priority, then the quietest after distance, then the oldest. Returns -1 when the new voice should not play. */
class FVoicePool
{
public:
	explicit FVoicePool(int Max) : MaxVoices(Max) {}
	int Max() const { return MaxVoices; }
	/** Returns the id of the voice that was stolen (or 0 if there was room), or -1 when refused. */
	int Request(const FVoice& V)
	{
		if ((int)Active.size() < MaxVoices) { Active.push_back(V); return 0; }
		size_t Worst = 0; for (size_t I = 1; I < Active.size(); ++I) if (Less(Active[I], Active[Worst])) Worst = I;
		if (!Less(Active[Worst], V)) return -1;   // the new voice is no better than the worst one: it does not play
		const int Stolen = Active[Worst].Id; Active[Worst] = V; return Stolen;
	}
	void Release(int Id) { Active.erase(std::remove_if(Active.begin(), Active.end(), [Id](const FVoice& V) { return V.Id == Id; }), Active.end()); }
	size_t Count() const { return Active.size(); }
	std::vector<FVoice> Active;
private:
	int MaxVoices;
	static double Score(const FVoice& V) { return AudioPriority(V.Class) * 1000.0 + V.Loudness / (1.0 + V.Distance / 1000.0) * 100.0 - V.Age; }
	static bool Less(const FVoice& A, const FVoice& B) { return Score(A) < Score(B); }
};
/** Distance gain: full inside the inner radius, inverse-square-ish falloff to zero at the outer radius. */
inline double DistanceGain(double Dist, double InnerCm, double OuterCm) { if (Dist <= InnerCm) return 1; if (Dist >= OuterCm) return 0; const double T = (Dist - InnerCm) / (OuterCm - InnerCm); return (1 - T) * (1 - T); }
/** Occlusion: each wall between listener and source cuts level by 6 dB and takes away high frequencies; a source behind more than 4 walls is silent for gameplay purposes. */
inline double OcclusionGain(int Walls) { return Walls <= 0 ? 1 : Walls > 4 ? 0 : std::pow(10.0, -6.0 * Walls / 20.0); }
inline double OcclusionLowpassHz(int Walls) { return Walls <= 0 ? 20000 : std::max(500.0, 20000.0 / (1 << std::min(Walls * 2, 6))); }
inline double DbToGain(double Db) { return std::pow(10.0, Db / 20.0); }
inline double GainToDb(double G) { return G <= 1e-9 ? -180 : 20.0 * std::log10(G); }
/** Ducking: while a high-priority sound plays, the buses listed fall by the given dB; attack 50 ms, release 400 ms. Returns the current duck in dB (negative). */
struct FDucker { double TargetDb = -8, Duck = 0, Attack = 0.05, Release = 0.4; bool bActive = false;
	double Tick(double Dt) { const double Goal = bActive ? TargetDb : 0; const double Rate = std::abs(TargetDb) / (bActive ? Attack : Release); if (Duck > Goal) Duck = std::max(Goal, Duck - Rate * Dt); else Duck = std::min(Goal, Duck + Rate * Dt); return Duck; } };
// ----- adaptive music
enum class EMusic : uint8_t { Silence, Lobby, Drop, Explore, Tension, Combat, Storm, FinalCircle, Victory, Defeat };
struct FMusicInputs { bool bInLobby = false, bFalling = false, bDead = false, bWon = false, bInCombat = false, bEnemyNear = false, bStormClose = false, bFinalCircle = false; };
inline EMusic MusicTarget(const FMusicInputs& I)
{
	if (I.bWon) return EMusic::Victory; if (I.bDead) return EMusic::Defeat; if (I.bInLobby) return EMusic::Lobby; if (I.bFalling) return EMusic::Drop; if (I.bInCombat) return EMusic::Combat; if (I.bFinalCircle) return EMusic::FinalCircle;
	if (I.bEnemyNear) return EMusic::Tension; if (I.bStormClose) return EMusic::Storm; return EMusic::Explore;
}
/** Switches only after the target has held for HoldSeconds and the minimum time in a state has passed, so a short scuffle does not flip the music back and forth. Victory and defeat switch at once. */
struct FMusicState { EMusic Now = EMusic::Silence; double InState = 0, Pending = 0; EMusic Want = EMusic::Silence; double HoldSeconds = 2.5, MinStay = 8; int Changes = 0;
	void Tick(double Dt, EMusic Target) { InState += Dt; if (Target != Want) { Want = Target; Pending = 0; } else Pending += Dt; if (Want == Now) return; const bool bUrgent = Want == EMusic::Victory || Want == EMusic::Defeat || Now == EMusic::Silence || Now == EMusic::Lobby || Want == EMusic::Drop;
		if (bUrgent || (Pending >= HoldSeconds && InState >= MinStay)) { Now = Want; InState = 0; Pending = 0; ++Changes; } } };
// ----- footsteps
enum class ESurface : uint8_t { Sand, Grass, Rock, Wood, Metal, Concrete, Water, Snow, Gravel, Mud, Tile, Foliage, Count };
inline const char* SurfaceName(ESurface S) { static const char* N[] = {"sand", "grass", "rock", "wood", "metal", "concrete", "water", "snow", "gravel", "mud", "tile", "foliage"}; return N[(int)S]; }
/** Footstep loudness and audible range per speed state. Crouch is quiet on purpose: sound is part of the game. */
inline double FootstepRangeCm(bool bSprint, bool bCrouch, ESurface S) { const double Base = bCrouch ? 600 : bSprint ? 2800 : 1700; const double Mul = S == ESurface::Metal || S == ESurface::Gravel ? 1.25 : S == ESurface::Water ? 1.15 : S == ESurface::Snow || S == ESurface::Mud || S == ESurface::Grass ? 0.8 : 1.0; return Base * Mul; }
/** A surface per physical material; anything unknown falls back to concrete so it is never silent. */
inline ESurface SurfaceFromName(const std::string& Name) { static const std::map<std::string, ESurface> M = {{"sand", ESurface::Sand}, {"grass", ESurface::Grass}, {"rock", ESurface::Rock}, {"stone", ESurface::Rock}, {"wood", ESurface::Wood}, {"metal", ESurface::Metal}, {"concrete", ESurface::Concrete}, {"water", ESurface::Water}, {"snow", ESurface::Snow}, {"gravel", ESurface::Gravel}, {"mud", ESurface::Mud}, {"tile", ESurface::Tile}, {"foliage", ESurface::Foliage}}; auto I = M.find(Name); return I == M.end() ? ESurface::Concrete : I->second; }
/** Loudness: a simple integrated level from mean-square samples in a window list; the real tool uses LUFS (K-weighted) in the editor, this is the unweighted version used for a CI sanity check. */
inline double RmsDb(const std::vector<double>& Samples) { if (Samples.empty()) return -180; double S = 0; for (double V : Samples) S += V * V; return GainToDb(std::sqrt(S / Samples.size())); }
}
