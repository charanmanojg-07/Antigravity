@echo off
setlocal
title Test Scheduling Planner
set "FROM=%~dp0planner"
set "TO=%USERPROFILE%\Test Scheduling Planner"
if not exist "%FROM%\manifest.json" (
  echo Please unzip the folder first: right-click the zip file, choose Extract All, then open Install again.
  pause
  exit /b 1
)
if exist "%TO%\" if not exist "%TO%\manifest.json" (
  echo There is already another folder here: "%TO%"
  echo Rename that folder, then open Install again. Nothing was changed.
  pause
  exit /b 1
)
robocopy "%FROM%" "%TO%" /MIR /NFL /NDL /NJH /NJS /NP >nul
if errorlevel 8 (
  echo The files could not be copied to "%TO%". Close Chrome and open Install again.
  pause
  exit /b 1
)
start "" chrome "%TO%\install.html" || (
  echo Google Chrome was not found. Install Chrome, then open Install again.
  pause
  exit /b 1
)
exit /b 0
