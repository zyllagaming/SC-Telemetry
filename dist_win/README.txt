================================================================
  ZG TELEMETRY DECK v4.4.1 — STAR CITIZEN 5.0 LOCAL TELEMETRY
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

WHAT'S NEW IN v4.4.1 (GLANCE ALTITUDE & NAV WARNINGS)
------------------------------------------------------------
- Altitude in Glance: Portrait and landscape Glance views show sea-level altitude (ALT ASL) and radar altitude (AGL) only when each value is reported. The readouts use fixed positions and the same meter formatting as Expanded.
- NAV mode: Weapons and shields warnings caused by their intentional shutdown are suppressed in Glance and Expanded. Panels show neutral states without changing reported values. Other warnings remain visible; SCM and unknown modes keep their previous warnings.

WHAT'S NEW IN v4.4.0 (STABILITY, ACCURACY & GLANCE NAVIGATION)
------------------------------------------------------------
- Stable flight display: Fixed the Expanded pilot view jumping as vertical speed changed. Dashboard telemetry updates existing elements in place, and entry transitions run only when the view or mode changes. Near-zero vertical speed displays as 0.0.
- Return to Glance: Expanded now has a large Glance button in the top bar and footer, including during quantum travel and standby. Both view choices are remembered.
- Accurate diagnostics and sessions: Packet loss is displayed as the percentage reported by the game. Diagnostics and the star map follow live telemetry and show disconnected or last-known states. Session reset errors are now visible.
- Star map: Location matching follows the reported location hierarchy, system topology is corrected, and labels avoid collisions. Maps open on the star map, with landing-zone details in a secondary tab.
- Clearer readings: Salvage now shows Ship Speed, Tracked Contract and Net aUEC Change. Unknown states are labeled Unknown, and door and lock states are separate. Status text and footer controls are easier to read.
- Human silhouette: On-foot health now uses a new original, theme-aware human spacesuit silhouette, colored by overall reported health only.

The web net aUEC change setting applies to all Glance and Expanded dashboard
readouts. The Session window still shows it on demand. OBS settings are independent.

WHAT'S NEW IN v4.3.0 (STATE ICONS, SALVAGE REDESIGN & STAR MAP)
  - Graphical inline SVG state icons in Glance (gear, VTOL, doors, lights,
    quantum, config, coupled, master mode, surface) with honest "Not reported"
    states.
  - Redesigned Salvage view: contract hero + progress bar, station-keeping drift
    readout, session aUEC earnings, and ship condition.
  - Fixed Glance footer clicks during live telemetry updates, plus dedicated
    Diagnostics and Session modals (with Session Reset).
  - Embedded schematic Star Map (Stanton, Pyro, Nyx) with live location matching
    and major landing-zone placeholder cards.
  - Soft view/mode/modal transitions (respects prefers-reduced-motion).

WHAT'S NEW IN v4.2.0 (FULL VEHICLE WIREFRAMES)
---------------------------------------------
- 159 original vehicle outlines in 167 SVG poses: 131 ships and 28 ground
  vehicles, covering 238 catalog identities.
- Alternate poses for 8 ships. These show their default flight pose until live
  pose switching is verified in-game.
- Releases are now built and attested by GitHub Actions.

WHAT'S NEW IN v4.1.2 (SECURITY UPDATE)
-------------------------------------
- Built with Go 1.27.5 and updated golang.org/x/net to v0.65.0, fixing
  CVE-2026-97044, CVE-2026-97047, CVE-2026-97048, CVE-2026-97049,
  CVE-2026-97050 and CVE-2026-97053.
- Thanks to Heavybob for the contribution (PR #1). No feature changes.

WHAT'S NEW IN v4.1.1 (GLANCE POLISH)
-----------------------------------
- Fixed Ursa / MOLE silhouette matching (stray control bytes) and match the
  class ID before display names, so renamed ships keep the right outline.
- Glance quantum transit follows the TRAVELING state; On-Foot / Glance labels
  use BREATHABLE, no R/s unit, ordinal BDL level, OUTSIDE ARMISTICE,
  NONE REPORTED jurisdiction, and STICK SHAKER.
- BUBBLE SHIELD only for exactly one reported shield face; aggregate-only
  shields show a neutral ring labeled LAYOUT NOT REPORTED.
- +N more alert pill opens the full alert list inside Glance (game-reported
  vs app-threshold tags). Health <= 5% is labeled LOW HEALTH.

WHAT'S NEW IN v4.1.0 (GLANCE VIEW, EXACT-CLASS SVGs & MOBIGLAS)
---------------------------------------------------------------
- Default Glance view (3-zone cockpit, exception-first alerts, no-scroll
  on 1280x720 landscape and 1080x1920 portrait) + preserved Expanded mode
  (?view=glance|expanded or toggle in Settings).
- First 6 exact-class original top-down SVG silhouettes: Anvil Liberator,
  Tumbril Cyclone, RSI Ursa, Argo MOLE, Drake Vulture, Aegis Gladius.
- Redesigned On-Foot mobiGlas view with smoked-glass panels, overall
  biometrics silhouette, 5 circular arc gauges, and 5-gauge Environment strip.
- Accuracy polish: >= 1,000,000 m altitude sentinel masked to unavailable,
  non-finite shield faces serialize as null (never red 0%), silent armed
  hoverbikes show NOT REPORTED, steady minor warnings trigger Master Caution,
  ship passengers show Crew Vitals / Environment, and immediate EventSource
  disconnect/stale handling on both dashboard and /chyron.