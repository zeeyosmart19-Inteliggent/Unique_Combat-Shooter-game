# Builds Unreal from source on Windows, then proves it with this project's server target.
# Usage: .\Tools\build_engine.ps1 -Engine D:\UE5 [-Branch 5.5] [-Linux]
param([Parameter(Mandatory)][string]$Engine, [string]$Branch = '5.5', [switch]$Linux)
$ErrorActionPreference = 'Stop'
$project = Join-Path (Split-Path $PSScriptRoot -Parent) 'Game\UniqueCombat.uproject'
if (-not (Test-Path $Engine)) {
    $parent = Split-Path $Engine -Parent
    New-Item -ItemType Directory -Force $parent | Out-Null
    $free = [math]::Floor((Get-Item $parent).PSDrive.Free / 1GB)
    if ($free -lt 250) { throw "Only $free GB free; about 250 GB is needed" }
    git clone --branch $Branch --depth 1 https://github.com/EpicGames/UnrealEngine.git $Engine
    if ($LASTEXITCODE) { throw 'Clone failed. Link your GitHub and Epic accounts: Docs/setup/engine_source_build.md' }
}
Set-Location $Engine
New-Item -ItemType Directory -Force 'uc-logs' | Out-Null
function Step($name, $file, [string[]]$arguments) {
    "== $name  $(Get-Date -Format HH:mm:ss)"
    & $file @arguments *> "uc-logs\$name.log"
    if ($LASTEXITCODE) { Get-Content "uc-logs\$name.log" -Tail 30; throw "FAILED: $name" }
}
$build = '.\Engine\Build\BatchFiles\Build.bat'
Step 'setup' '.\Setup.bat' @('--force')
Step 'projectfiles' '.\GenerateProjectFiles.bat' @()
foreach ($t in 'ShaderCompileWorker', 'UnrealEditor', 'UnrealGame', 'UnrealServer') { Step $t $build @($t, 'Win64', 'Development', '-WaitMutex') }
Step 'UniqueCombatEditor' $build @('UniqueCombatEditor', 'Win64', 'Development', "-project=$project", '-WaitMutex')
Step 'UniqueCombatServer' $build @('UniqueCombatServer', 'Win64', 'Development', "-project=$project", '-WaitMutex')
if ($Linux) {
    if (-not $env:LINUX_MULTIARCH_ROOT) { throw 'Install the Linux cross-compile toolchain first (LINUX_MULTIARCH_ROOT is not set)' }
    Step 'UniqueCombatServerLinux' $build @('UniqueCombatServer', 'Linux', 'Development', "-project=$project", '-WaitMutex')
}
"Done. Save the location with: setx UE_ROOT `"$Engine`""
