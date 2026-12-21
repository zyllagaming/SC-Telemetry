@echo off
rem ZG Telemetry Deck v3 - local Star Citizen 5.0 telemetry app (Display-Only).
rem Launches cleanly in the Windows system tray and opens a chromeless window (no URL bar/tabs).
cd /d "%~dp0"
start "" ZG_SC_Telemetry.exe %*
