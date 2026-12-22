using UnrealBuildTool;
using System.Collections.Generic;

public class UniqueCombatClientTarget : TargetRules
{
	public UniqueCombatClientTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Client;
		DefaultBuildSettings = BuildSettingsVersion.V5;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("UniqueCombat");
	}
}
