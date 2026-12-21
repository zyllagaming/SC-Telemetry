@echo off
rem Starts ZG Telemetry Deck v3 in Demo Mode (simulated telemetry, no game needed).
cd /d "%~dp0"
start "" ZG_SC_Telemetry.exe -demo %*
