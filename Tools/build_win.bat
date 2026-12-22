@echo off
rem Usage: build_win.bat <UE_ROOT> <UPROJECT> <OUT>
"%~1\Engine\Build\BatchFiles\RunUAT.bat" BuildCookRun -project="%~2" -noP4 -platform=Win64 -clientconfig=Development -build -cook -stage -pak -archive -archivedirectory="%~3"
