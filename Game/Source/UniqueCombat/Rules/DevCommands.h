// UNIQUE COMBAT - Developer commands: the one list used by the console, the server check and Docs/dev/commands.md (Tools/gen_commands.py).
#pragma once
#include <cmath>
#include <cstdlib>
#include <string>
#include <vector>
namespace UCRules {
enum class EDevCommand { God, Heal, GiveWeapon, GiveAmmo, GiveMats, Teleport, SetZone, SkipPhase, SpawnLoot, KillMe, Ghost, TimeScale, Crowd, Range, Weather };
struct FDevArg { const char* Name; double Min, Max; bool bOptional = false; double Default = 0; };
struct FDevCommand { EDevCommand Id; const char* Name; std::vector<FDevArg> Args; const char* Help; };
inline const std::vector<FDevCommand>& DevCommands()
{
	// One entry per line: Tools/gen_commands.py reads this block.
	static const std::vector<FDevCommand> C = {
		{EDevCommand::God, "uc.god", {}, "Turns damage to your character off or on."},
		{EDevCommand::Heal, "uc.heal", {}, "Full health and shield."},
		{EDevCommand::GiveWeapon, "uc.giveweapon", {{"id", 1, 9999}, {"rarity", 0, 4, true, 0}}, "Gives an item by its id, with a full magazine. Rarity 0 common to 4 legendary."},
		{EDevCommand::GiveAmmo, "uc.giveammo", {{"amount", 1, 999, true, 200}}, "Adds ammunition of every type."},
		{EDevCommand::GiveMats, "uc.givemats", {{"amount", 1, 999, true, 500}}, "Adds timber, stone and alloy."},
		{EDevCommand::Teleport, "uc.teleport", {{"x", -250000, 250000}, {"y", -250000, 250000}, {"z", -5000, 100000}}, "Moves you to a position in centimetres."},
		{EDevCommand::SetZone, "uc.setzone", {{"phase", 0, 30}}, "Jumps to a storm phase, starting at its waiting time."},
		{EDevCommand::SkipPhase, "uc.skipphase", {}, "Ends the current wait: warmup, flight, storm pause or storm movement."},
		{EDevCommand::SpawnLoot, "uc.spawnloot", {{"count", 1, 20, true, 1}}, "Places loot containers in front of you."},
		{EDevCommand::KillMe, "uc.killme", {}, "Eliminates your character through the normal damage path."},
		{EDevCommand::Ghost, "uc.ghost", {}, "Flies through walls, or returns to walking."},
		{EDevCommand::TimeScale, "uc.timescale", {{"scale", 0.1, 4}}, "Changes game speed for everyone on the server."},
		{EDevCommand::Crowd, "uc.crowd", {{"count", 1, 99}}, "Adds labelled test bots near you, for the 100-character performance test."},
		{EDevCommand::Range, "uc.range", {}, "Places targets at 10 to 200 metres in front of you. They show damage and time to eliminate."},
		{EDevCommand::Weather, "uc.weather", {{"kind", -1, 5}}, "Forces the weather for everyone: 0 clear, 1 overcast, 2 rain, 3 fog, 4 sandstorm, 5 lightning. -1 returns to the schedule."},
	};
	return C;
}
struct FDevCall { const FDevCommand* Command = nullptr; std::vector<double> Args; std::string Error; };
/** Checks name, argument count, number format and range. Command is null when anything is wrong. */
inline FDevCall ParseDevCommand(const std::vector<std::string>& Words)
{
	FDevCall R;
	if (Words.empty()) { R.Error = "Empty command"; return R; }
	const FDevCommand* C = nullptr;
	for (const FDevCommand& D : DevCommands()) if (Words[0] == D.Name) C = &D;
	if (!C) { R.Error = "Unknown command"; return R; }
	if (Words.size() - 1 > C->Args.size()) { R.Error = "Too many arguments"; return R; }
	for (std::size_t i = 0; i < C->Args.size(); ++i)
	{
		const FDevArg& A = C->Args[i];
		if (i + 1 >= Words.size()) { if (!A.bOptional) { R.Error = std::string("Missing ") + A.Name; return R; } R.Args.push_back(A.Default); continue; }
		const std::string& W = Words[i + 1];
		char* End = nullptr; const double V = std::strtod(W.c_str(), &End);
		if (W.empty() || *End != 0 || !std::isfinite(V) || V < A.Min || V > A.Max) { R.Error = std::string("Bad value for ") + A.Name; return R; }
		R.Args.push_back(V);
	}
	R.Command = C; return R;
}
}
