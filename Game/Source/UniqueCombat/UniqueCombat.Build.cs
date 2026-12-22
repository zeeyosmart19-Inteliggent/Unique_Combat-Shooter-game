using UnrealBuildTool;

public class UniqueCombat : ModuleRules
{
	public UniqueCombat(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[] {
			"Core","CoreUObject","Engine","InputCore","EnhancedInput","NetCore",
			"RenderCore","RHI","Slate","SlateCore",
			"GameplayAbilities","GameplayTags","GameplayTasks","UMG","CommonUI","OnlineSubsystem","HTTP","Json","AIModule","Niagara","ReplicationGraph","HTTPServer"
		});
		PublicIncludePaths.AddRange(new string[] { "UniqueCombat" });
	}
}
