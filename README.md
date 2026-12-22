# ZG Telemetry Deck

**Local-only, display-only Star Citizen Telemetry dashboard and transparent OBS Browser Source chyron.**
*an app brought to you by ZG. (and Grok)*

ZG Telemetry Deck is a single, standalone Windows app. It reads Star Citizen's official local Telemetry API (`sc.game.telemetry.v1.GameTelemetryService.TelemetryStream` on `127.0.0.1:2942`) and shows live cockpit-style displays in your browser, on a side monitor, or as a transparent overlay in OBS Studio.

Current version: **v4.0.4**

## Key Features

- **Portrait (1080×1920) and Landscape dashboards** — auto-picks the layout for your screen, or force it with `/portrait` or `?layout=portrait|landscape`.
- **Auto-switching Atmospheric Glass-Cockpit PFD** — switches to an aircraft-style primary flight display in atmosphere, with IAS, ASL, AGL, VSI tapes and an aviation HSI compass.
- **Dedicated Turret Gunner MFD** — activates automatically in gunner/turret seats.
- **Manufacturer-themed MFDs** — displays styled after each ship manufacturer's in-game HUD palette, including a bespoke **Tumbril Cyclone** ground-vehicle MFD, plus dedicated on-foot, mining and salvage views.
- **Ground vehicles, buggies & hoverbikes** — when Star Citizen 5.0 reports only your seat (e.g. `TMBL_Cyclone_SCItem_Seat_Driver_…` with no vehicle data), the deck identifies the vehicle and manufacturer from the seat name (Cyclone, Dragonfly, Nox, Pulse, STV, ROC, Ursa, and more), applies its manufacturer theme, and shows live environment conditions (atmosphere, external temp, radiation, gravity, pressure) plus driver vitals. The OBS chyron shows the vehicle name too.
- **Visual-only master caution / warning popups** — no audio alerts.
- **Session aUEC delta and deaths/incapacitations tracker** — with independent Web (dashboard) and OBS (chyron) toggles in Settings.
- **Rotating screenshot Standby screen** — shows Zylla Gaming Star Citizen captures while waiting for telemetry.
- **Clean system tray app and QUIT shutdown** — tray menu, in-app Quit button, and `/api/shutdown`; no lingering processes.
- **Transparent `/chyron` OBS Browser Source** — top- or bottom-center banner, with **strictly zero shard name / shard ID** shown on stream.

## Quick Start (Windows)

1. **Download** `ZG_SC_Telemetry.exe` from the [Releases](https://github.com/zyllagaming/SC-Telemetry/releases/latest) page and put it in its own folder, e.g. `C:\ZG_SC_Telemetry\`.
2. **Enable Star Citizen's local Telemetry API:** in Star Citizen, open *Options → Comms, FOIP, VR & Head Tracking* and enable **Game Telemetry** (generate a passphrase if prompted). ZG Telemetry Deck auto-detects the passphrase from `StarCitizen\<CHANNEL>\USER\Client\*\Profiles\default\attributes.xml` across LIVE / PTU / EPTU / TECH-PREVIEW / HOTFIX installs on any drive (C: through Z:). You can also enter the passphrase manually in Settings, or list extra install folders under `gameRoots` in `config.json`.
3. **Run** `ZG_SC_Telemetry.exe`. It sits in the Windows system tray and opens a clean chromeless dashboard window.
   - *Windows SmartScreen note:* Because this free, open-source `.exe` isn't code-signed with a paid certificate, Windows may show "Windows protected your PC" on first launch—click **More info → Run anyway** (or inspect the code and build it from source below).
4. **Open the dashboard:** [http://127.0.0.1:8765](http://127.0.0.1:8765)
5. **Add the OBS overlay:** in OBS Studio add a **Browser Source** pointing to [http://127.0.0.1:8765/chyron](http://127.0.0.1:8765/chyron), size **1920×1080**.
   - Top-center (recommended): `http://127.0.0.1:8765/chyron?pos=top`
   - Bottom-center: `http://127.0.0.1:8765/chyron?pos=bottom`
   - Always-visible for positioning: `http://127.0.0.1:8765/chyron?pos=top&autohide=0`
   - Optional: `&delta=1|0`, `&deaths=1|0`

**Testing without the game:** open `http://127.0.0.1:8765/?demo=1`, or start the app with `ZG_SC_Telemetry.exe -demo`.

**Tablet / sim-pit viewing on your LAN:** start with `ZG_SC_Telemetry.exe -lan` to bind `0.0.0.0` instead of local-only `127.0.0.1`, then open `http://<this-PC-LAN-IP>:8765` from the other device.

Other flags: `-port`, `-open=false`, `-fullscreen`, `-game <host:port>`, `-demo-scene <scene>`.

Quit cleanly with the top-bar **Quit** button, **Settings → Quit ZG Telemetry**, or the system tray menu.

## Building from Source

Requires [Go](https://go.dev/dl/) 1.27 or newer. All web assets (UI, fonts, logos, standby images) are embedded in the binary.

```bash
git clone https://github.com/zyllagaming/SC-Telemetry.git
cd SC-Telemetry
go build .
```

Cross-compile the Windows release build from any OS:

```bash
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H=windowsgui" -o dist_win/ZG_SC_Telemetry.exe .
```

### App icon & Windows version info

The Windows `.exe` carries the Zylla Gaming emblem as its app icon (Explorer, taskbar, Alt+Tab) and Windows version details (right-click → **Properties → Details**: File/Product Version, Product Name `ZG Telemetry Deck`, Company `Zylla Gaming`). Both come from the committed resource file `resource_windows_amd64.syso`, which Go links automatically into Windows amd64 builds only (Linux/macOS builds ignore it).

To make a release build with a versioned file name:

```bash
./tools/build_windows.sh
```

This writes `dist_win/ZG_SC_Telemetry_v<version>.exe` plus an identical `dist_win/ZG_SC_Telemetry.exe`. The version comes from one place, `const version = "..."` in `main.go`: bump it, then run the script. If [`goversioninfo`](https://github.com/josephspurrier/goversioninfo) is installed (`go install github.com/josephspurrier/goversioninfo/cmd/goversioninfo@latest`), the script updates `versioninfo.json` and regenerates `resource_windows_amd64.syso` with the new version before building.

- `assets/zg_telemetry.ico`: multi-size icon (16, 24, 32, 48, 64, 128, 256 px) made from `assets/zg_emblem_512.png` by `tools/make_icon.py` (only needed if the emblem changes).
- `tools/inspect_pe_resources.py <exe>`: lists the icon sizes and version strings embedded in a built `.exe`.

## Zylla Gaming

- Twitch: [twitch.tv/zyllagaming](https://www.twitch.tv/zyllagaming)
- YouTube: [@ZyllaGaming](https://www.youtube.com/@ZyllaGaming)
- X: [@ZyllaGaming](https://x.com/ZyllaGaming)
- Rumble: [rumble.com/c/c-7723497](https://rumble.com/c/c-7723497)

**Star Citizen referral code:** `STAR-3GDR-6JJ9` — [https://robertsspaceindustries.com/enlist?referral=STAR-3GDR-6JJ9](https://robertsspaceindustries.com/enlist?referral=STAR-3GDR-6JJ9)

## CIG Compliance & Made By The Community

- **Strictly Display-Only (CIG Developer Terms Sec. 4):** a read-only TelemetryStream consumer. It never sends game actions and never calls `TriggerGameAction` or `ListTriggerableActions`.
- **Local-Only (CIG Developer Terms Sec. 5):** binds to `127.0.0.1` by default, with zero cloud, telemetry, or analytics uploads. The passphrase is auto-detected locally and never leaves your PC.
- **Made By The Community.**
- This is an independent, unofficial fan tool, neither endorsed nor supported by Roberts Space Industries or Cloud Imperium Games.

> Star Citizen®, Roberts Space Industries® and Cloud Imperium® are registered trademarks of Cloud Imperium Rights LLC.

## License

Source code: [MIT License](LICENSE), Copyright (c) 2026 Zylla Gaming. Bundled fonts are under the SIL Open Font License (see `web/fonts/FONTS_LICENSE.txt`). Star Citizen developer terms are included in `licenses/`.
