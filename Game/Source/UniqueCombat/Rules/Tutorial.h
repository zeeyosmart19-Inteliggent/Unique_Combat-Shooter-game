// UNIQUE COMBAT - Phase 26.1. First-time experience: tutorial steps as a state machine, skippable, resumable, with hints that stop when the player already knows the thing.
// AUTHORITY ROLE: CLIENT only for hints; the tutorial match itself runs offline in the practice range and grants no rewards.
#pragma once
#include <algorithm>
#include <cstdint>
#include <set>
#include <string>
#include <vector>
namespace UCRules {
enum class ETutStep : uint8_t { Move, Look, Jump, Sprint, PickUp, Equip, Shoot, Reload, Heal, Build, Edit, Loot, Storm, Revive, Done, Count };
inline const char* TutKey(ETutStep S) { static const char* K[] = {"tut.move", "tut.look", "tut.jump", "tut.sprint", "tut.pickup", "tut.equip", "tut.shoot", "tut.reload", "tut.heal", "tut.build", "tut.edit", "tut.loot", "tut.storm", "tut.revive", "tut.done"}; return K[(int)S]; }
struct FTutorial
{
	ETutStep Step = ETutStep::Move; std::set<int> Skipped; bool bSkippedAll = false; double StepTime = 0; int Completed = 0;
	/** The player did what the step asks. Returns true if the step advanced. A completion for another step is ignored (the player can do things in any order, but each step counts once). */
	bool Did(ETutStep What) { if (Step == ETutStep::Done || What != Step) return false; Advance(); return true; }
	void Tick(double Dt) { StepTime += Dt; }
	/** After 25 seconds on one step, show the hint again; after 90, offer to skip it. */
	bool ShowHint() const { return Step != ETutStep::Done && StepTime >= 25; }
	bool OfferSkip() const { return Step != ETutStep::Done && StepTime >= 90; }
	void SkipStep() { if (Step != ETutStep::Done) { Skipped.insert((int)Step); Advance(); --Completed; } }
	void SkipAll() { bSkippedAll = true; Step = ETutStep::Done; }
	bool Finished() const { return Step == ETutStep::Done; }
	/** Saved as one number: the next step to show, or 100 for finished. A damaged value restarts from the beginning rather than crashing. */
	int Save() const { return Finished() ? 100 : (int)Step; }
	void Load(int V) { if (V == 100) Step = ETutStep::Done; else if (V >= 0 && V < (int)ETutStep::Done) Step = (ETutStep)V; else Step = ETutStep::Move; StepTime = 0; }
	/** The first real match is offered once the basics (move, shoot, heal) are done or the whole tutorial was skipped. */
	bool MayQueueFirstMatch() const { return Finished() || (int)Step > (int)ETutStep::Heal; }
private:
	void Advance() { Step = (ETutStep)((int)Step + 1); StepTime = 0; ++Completed; }
};
}
