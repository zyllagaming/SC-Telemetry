#!/usr/bin/env bash
# Build the Windows amd64 release .exe with the embedded Zylla Gaming icon and
# Windows VERSIONINFO (File/Product Version, Product Name, Company, Copyright).
#
# The version is read from ONE place: `const version = "x.y.z"` in main.go.
# For a new release, bump that constant and run this script.
#
#   ./tools/build_windows.sh
#
# Produces dist_win/ZG_SC_Telemetry_v<version>.exe and an identical copy
# dist_win/ZG_SC_Telemetry.exe (the stable direct-download name).
#
# Regenerating the icon (only if the emblem changes):
#   python3 tools/make_icon.py        # needs Pillow + numpy
#
# Regenerating resource_windows_amd64.syso needs goversioninfo:
#   go install github.com/josephspurrier/goversioninfo/cmd/goversioninfo@latest
# The .syso is committed, so a plain `go build` for Windows also embeds the
# icon and version info as long as the .syso is up to date.
set -euo pipefail
cd "$(dirname "$0")/.."

VERSION="$(sed -n 's/^const version = "\(.*\)"$/\1/p' main.go)"
if [ -z "$VERSION" ]; then echo "could not read version from main.go" >&2; exit 1; fi
PARTS=(${VERSION//./ })
MAJ=${PARTS[0]:-0}; MIN=${PARTS[1]:-0}; PAT=${PARTS[2]:-0}; BLD=${PARTS[3]:-0}
EXE="ZG_SC_Telemetry_v${VERSION}.exe"

GVI="$(command -v goversioninfo || true)"
[ -z "$GVI" ] && [ -x "$(go env GOPATH)/bin/goversioninfo" ] && GVI="$(go env GOPATH)/bin/goversioninfo"
if [ -n "$GVI" ]; then
  python3 - "$VERSION" "$MAJ" "$MIN" "$PAT" "$BLD" "$EXE" <<'PY'
import json, sys
v, maj, mi, pat, bld, exe = sys.argv[1:]
d = json.load(open("versioninfo.json", encoding="utf-8"))
for k in ("FileVersion", "ProductVersion"):
    d["FixedFileInfo"][k] = {"Major": int(maj), "Minor": int(mi), "Patch": int(pat), "Build": int(bld)}
    d["StringFileInfo"][k] = f"{maj}.{mi}.{pat}.{bld}"
d["StringFileInfo"]["OriginalFilename"] = exe
json.dump(d, open("versioninfo.json", "w", encoding="utf-8"), indent="\t", ensure_ascii=False)
open("versioninfo.json", "a", encoding="utf-8").write("\n")
PY
  "$GVI" -64 -o resource_windows_amd64.syso versioninfo.json
  echo "regenerated resource_windows_amd64.syso for v${VERSION}"
else
  echo "goversioninfo not found - using committed resource_windows_amd64.syso" >&2
fi

mkdir -p dist_win
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H=windowsgui" -o "dist_win/${EXE}" .
cp -f "dist_win/${EXE}" dist_win/ZG_SC_Telemetry.exe
( cd dist_win && sha256sum "${EXE}" ZG_SC_Telemetry.exe )
