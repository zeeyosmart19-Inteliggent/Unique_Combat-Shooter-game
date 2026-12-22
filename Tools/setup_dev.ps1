# Checks the tools this project needs on Windows. Installs nothing. Exit code 1 when something required is missing.
$script:missing = 0
function Row($state, $name, $text) { '{0,-9} {1,-18} {2}' -f $state, $name, $text }
function Check($name, [scriptblock]$probe, $help, [bool]$required = $true) {
    $out = $null
    try { $out = (& $probe 2>&1 | Select-Object -First 1) } catch { }
    if ($out -and $out -isnot [System.Management.Automation.ErrorRecord]) { Row 'ok' $name $out }
    elseif ($required) { $script:missing++; Row 'MISSING' $name $help }
    else { Row 'optional' $name $help }
}
Check 'git' { git --version } 'https://git-scm.com'
Check 'git-lfs' { git lfs version } 'winget install GitHub.GitLFS, then git lfs install'
Check 'python3' { python --version } '3.9 or newer: https://python.org'
Check 'node 24+' { $v = node --version; if ([int]($v.TrimStart('v').Split('.')[0]) -ge 24) { $v } } 'https://nodejs.org'
Check 'dotnet' { dotnet --version } '.NET 8 SDK: https://dotnet.microsoft.com'
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
Check 'VS Build Tools' { if (Test-Path $vswhere) { & $vswhere -latest -products * -version '[17.8,18.0)' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property displayName } } 'Visual Studio 2022 with Game development with C++'
Check 'Windows SDK' { Get-ChildItem (Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\Include') -Name | Select-Object -Last 1 } 'Add the Windows 11 SDK in the Visual Studio Installer'
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
Check 'Android SDK' { if (Test-Path (Join-Path $sdk 'platform-tools')) { $sdk } } 'Only for Android builds. See Docs/setup/platform_packaging.md' $false
Check 'Android NDK' { if ($env:NDKROOT -and (Test-Path $env:NDKROOT)) { $env:NDKROOT } } 'Only for Android builds; set NDKROOT' $false
Check 'Linux toolchain' { if ($env:LINUX_MULTIARCH_ROOT -and (Test-Path $env:LINUX_MULTIARCH_ROOT)) { $env:LINUX_MULTIARCH_ROOT } } 'Only for Linux servers; set LINUX_MULTIARCH_ROOT' $false
Check 'docker' { docker --version } 'Only for server images' $false
Check 'Unreal Engine' { if ($env:UE_ROOT -and (Test-Path (Join-Path $env:UE_ROOT 'Engine\Build\BatchFiles\RunUAT.bat'))) { $env:UE_ROOT } } 'Set UE_ROOT. See Docs/setup/engine_source_build.md' $false
$free = [math]::Floor((Get-PSDrive (Get-Location).Drive.Name).Free / 1GB)
if ($free -ge 300) { Row 'ok' 'Disk' "$free GB free" } else { Row 'optional' 'Disk' "$free GB free; a source build needs about 250 GB" }
''; "$script:missing required item(s) missing"
if ($script:missing) { exit 1 }
