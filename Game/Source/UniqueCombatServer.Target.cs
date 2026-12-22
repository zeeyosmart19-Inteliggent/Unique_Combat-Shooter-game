using UnrealBuildTool;
using System.Collections.Generic;

public class UniqueCombatServerTarget : TargetRules
{
	public UniqueCombatServerTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Server;
		DefaultBuildSettings = BuildSettingsVersion.V5;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("UniqueCombat");
	}
}
