#include "Modules/ModuleManager.h"
#include "Game/UCCheatManager.h"
class FUniqueCombatModule : public FDefaultGameModuleImpl
{
public:
	virtual void StartupModule() override { UUCCheatManager::Install(); }
};
IMPLEMENT_PRIMARY_GAME_MODULE(FUniqueCombatModule, UniqueCombat, "UniqueCombat");
