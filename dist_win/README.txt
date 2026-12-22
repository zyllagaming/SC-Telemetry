================================================================
  ZG TELEMETRY DECK v4.0.3 — STAR CITIZEN 5.0 LOCAL TELEMETRY
  an app brought to you by ZG. (and Grok)
  Made by the Community · Strictly Display-Only · Local-Only
================================================================

QUICK START
-----------
1. In Star Citizen 5.0, open Options -> Comms, FOIP, VR & Head Tracking
   and enable "Game Telemetry" (generate a passphrase if prompted).
2. Double-click ZG_SC_Telemetry.exe (or Start_ZG_Telemetry.bat).
   - Auto-detects your Star Citizen passphrase across LIVE / PTU / EPTU /
     TECH-PREVIEW / HOTFIX installs on all drives.
   - Opens in a clean chromeless cockpit window and sits in the Windows
     system tray.
   - Use the top-bar "Quit" button, Settings -> Quit ZG Telemetry, or the
     system tray menu to shut down cleanly with zero lingering processes.

WHAT'S NEW IN v4.0.0
--------------------
- Auto-Switching Atmospheric Flight PFD: Automatically shifts into a real-world
  aircraft glass-cockpit PFD (Airspeed & Altitude/AGL/VSI vertical tapes,
  aviation HSI compass, atmo density/pressure/gravity/temp strip, STALL
  stick-shaker banner) styled in the active ship manufacturer's MFD palette.
- Dedicated Turret Gunner MFD Mode: Auto-activates in gunner seats with turret
  weapons, gunfire recoil activity bar, fire-control pills, turret NVG, and
  host ship shields/hull/alerts.
- Bespoke Tumbril Cyclone MFD Theme: Chamfered ochre-copper frames, vermilion
  accents, electric sky-cyan power pips, and crisp white speed readouts.
- Rotating Screenshot Standby Screen: Displays 5 of ZyllaGaming's clean Star
  Citizen captures while waiting for telemetry or on the main menu/loading.
- Ship Transformation State, Timed Contract Countdowns & Visual-Only Master
  Caution Banner (zero audio alerts).
- Session aUEC Delta & Session Deaths/Incap Counters with independent Web and
  OBS checkboxes in Settings (persisted to config.json).
- Clean In-App Quit Button & /api/shutdown endpoint.
- Removed "ON-FOOT" labels and player name from telemetry screens.

================================================================
OBS STUDIO BROWSER SOURCE OVERLAYS (INCLUDED)
================================================================
Add a Browser Source in OBS Studio (1920 x 1080, transparent background):

  Top-Center Chyron (Recommended):
    http://127.0.0.1:8765/chyron?pos=top

  Bottom-Center Chyron:
    http://127.0.0.1:8765/chyron?pos=bottom

  Always-Visible Preview (for positioning in OBS):
    http://127.0.0.1:8765/chyron?pos=top&autohide=0

Optional query overrides: &delta=1|0  &deaths=1|0 (or toggle in Settings).
PRIVACY GUARANTEE: Shard Name and Shard ID are NEVER displayed on OBS overlays.

================================================================
ZYLLAGAMING COMMUNITY & LINKS
================================================================
- Twitch:   https://www.twitch.tv/zyllagaming
- YouTube:  https://www.youtube.com/@ZyllaGaming
- X:        https://x.com/ZyllaGaming
- Rumble:   https://rumble.com/c/c-7723497
- Star Citizen Referral Code: STAR-3GDR-6JJ9
  https://robertsspaceindustries.com/enlist?referral=STAR-3GDR-6JJ9

================================================================
COMPLIANCE & LEGAL
================================================================
- Strictly Display-Only (CIG Sec. 4): Read-only TelemetryStream consumer;
  never invokes TriggerGameAction or ListTriggerableActions.
- Local-Only (CIG Sec. 5): Binds 127.0.0.1 by default, zero telemetry/analytics.
- Zero Ripped Assets (CIG Sec. 3): All UI graphics, wireframes, and themes are
  100% original geometric SVG & CSS.

Independent, unofficial community project; neither endorsed nor supported by
Roberts Space Industries or Cloud Imperium Games. Star Citizen, Roberts Space
Industries, and all related images, trademarks, and game content are the
property of Cloud Imperium Rights LLC and Cloud Imperium Games.
