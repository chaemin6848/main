#!/usr/bin/env bash
# Qwen3.app 을 만들어 응용 프로그램 폴더에 설치한다.
#   ./build_app.sh               설치 (모델도 미리 내려받음)
#   ./build_app.sh --no-download 모델은 앱을 처음 열 때 받음
#   ./build_app.sh --uninstall   앱과 설정 지우기 (모델 캐시는 남김)
set -euo pipefail
cd "$(dirname "$0")"
SRC="$(pwd)"
NAME="Qwen3"
SUP="$HOME/Library/Application Support/$NAME"
VENV="$SUP/venv"
DOWNLOAD=1

for a in "$@"; do
  case "$a" in
    --no-download) DOWNLOAD=0 ;;
    --uninstall)
      pkill -f "$NAME.app/Contents/Resources/app.py" 2>/dev/null || true
      for d in "/Applications/$NAME.app" "$HOME/Applications/$NAME.app"; do
        [ -d "$d" ] && rm -rf "$d" && echo "지움: $d"
      done
      [ -d "$SUP" ] && rm -rf "$SUP" && echo "지움: $SUP"
      echo "내려받은 모델은 ~/.cache/huggingface/hub 에 남아 있습니다 (Qwen3 폴더만 지우면 됨)."
      exit 0 ;;
    *) echo "모르는 옵션: $a" >&2; exit 2 ;;
  esac
done

# ---------------------------------------------------------------- checks
if [ "$(uname -s)" != "Darwin" ] || [ "$(uname -m)" != "arm64" ]; then
  echo "Apple Silicon Mac(M1/M2/M3/M4)에서만 돌아갑니다." >&2; exit 1
fi
OSV="$(sw_vers -productVersion)"
if [ "$(printf '%s\n' 13.5 "$OSV" | sort -V | head -1)" != "13.5" ]; then
  echo "macOS 13.5 이상이 필요합니다 (지금 $OSV)." >&2; exit 1
fi

PY=""
for c in python3.13 python3.12 python3.11 python3.10 /opt/homebrew/bin/python3 python3; do
  if command -v "$c" >/dev/null 2>&1 &&
     "$c" -c 'import sys,platform; sys.exit(0 if sys.version_info>=(3,10) and platform.machine()=="arm64" else 1)' 2>/dev/null; then
    PY="$(command -v "$c")"; break
  fi
done
if [ -z "$PY" ]; then
  echo "arm64용 Python 3.10 이상이 필요합니다. 예: brew install python@3.12" >&2; exit 1
fi

# ---------------------------------------------------------------- python env
echo "1/4 Python 환경 ($("$PY" --version), $PY)"
mkdir -p "$SUP"
if [ ! -x "$VENV/bin/python" ] || ! "$VENV/bin/python" -c 'import sys' 2>/dev/null; then
  rm -rf "$VENV"
  "$PY" -m venv "$VENV"
fi
"$VENV/bin/python" -m pip install -q --upgrade pip
"$VENV/bin/python" -m pip install -q -r "$SRC/requirements.txt"

# ---------------------------------------------------------------- bundle
if [ -w /Applications ]; then DEST="/Applications"; else DEST="$HOME/Applications"; mkdir -p "$DEST"; fi
APP="$DEST/$NAME.app"
BUILD="$SUP/build/$NAME.app"
echo "2/4 앱 만들기 → $APP"
rm -rf "$SUP/build"
mkdir -p "$BUILD/Contents/MacOS" "$BUILD/Contents/Resources"
cp "$SRC"/{qwen,app,web,tools,workspace,store,extract}.py "$BUILD/Contents/Resources/"
cp -R "$SRC/ui" "$BUILD/Contents/Resources/ui"

# icon
ICONSET="$SUP/build/$NAME.iconset"
mkdir -p "$ICONSET"
"$VENV/bin/python" "$SRC/make_icon.py" "$SUP/build/icon.png"
for s in 16 32 128 256 512; do
  sips -z $s $s "$SUP/build/icon.png" --out "$ICONSET/icon_${s}x${s}.png" >/dev/null
  sips -z $((s*2)) $((s*2)) "$SUP/build/icon.png" --out "$ICONSET/icon_${s}x${s}@2x.png" >/dev/null
done
iconutil -c icns "$ICONSET" -o "$BUILD/Contents/Resources/$NAME.icns"

VERSION="$(date +%Y.%m.%d)"
cat > "$BUILD/Contents/Info.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>$NAME</string>
  <key>CFBundleDisplayName</key><string>$NAME</string>
  <key>CFBundleIdentifier</key><string>local.qwen3.chat</string>
  <key>CFBundleExecutable</key><string>$NAME</string>
  <key>CFBundleIconFile</key><string>$NAME</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>$VERSION</string>
  <key>CFBundleVersion</key><string>$VERSION</string>
  <key>LSMinimumSystemVersion</key><string>13.5</string>
  <key>LSArchitecturePriority</key><array><string>arm64</string></array>
  <key>LSApplicationCategoryType</key><string>public.app-category.productivity</string>
  <key>NSHighResolutionCapable</key><true/>
  <key>NSSupportsAutomaticGraphicsSwitching</key><true/>
</dict>
</plist>
EOF

cat > "$BUILD/Contents/MacOS/$NAME" <<'EOF'
#!/bin/bash
# Finder에서 열면 PATH가 짧으므로 직접 정한다
export PATH="/usr/bin:/bin:/usr/sbin:/sbin:/opt/homebrew/bin"
export PYTHONDONTWRITEBYTECODE=1
SUP="$HOME/Library/Application Support/Qwen3"
RES="$(cd "$(dirname "$0")/../Resources" && pwd)"
PY="$SUP/venv/bin/python"
LOG="$SUP/app.log"
if [ ! -x "$PY" ]; then
  /usr/bin/osascript -e 'display alert "Qwen3" message "설치가 깨졌습니다. qwen3-mac 폴더에서 ./build_app.sh 를 다시 실행하세요."'
  exit 1
fi
# 로그가 5MB를 넘으면 새로 시작
if [ -f "$LOG" ] && [ "$(stat -f%z "$LOG")" -gt 5000000 ]; then mv -f "$LOG" "$LOG.old"; fi
echo "=== $(date) ===" >>"$LOG"
"$PY" "$RES/app.py" >>"$LOG" 2>&1
code=$?
if [ $code -ne 0 ]; then
  /usr/bin/osascript -e "display alert \"Qwen3가 종료되었습니다 (코드 $code)\" message \"자세한 내용: ~/Library/Application Support/Qwen3/app.log\""
fi
exit $code
EOF
chmod +x "$BUILD/Contents/MacOS/$NAME"

# 직접 만든 앱이라 격리 속성이 없지만, 로컬 서명을 붙여 Gatekeeper 경고를 피한다
codesign --force --deep --sign - "$BUILD" >/dev/null 2>&1 || true

pkill -f "$NAME.app/Contents/Resources/app.py" 2>/dev/null || true
rm -rf "$APP"
mv "$BUILD" "$APP"
rm -rf "$SUP/build"
LSREG="/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"
[ -x "$LSREG" ] && "$LSREG" -f "$APP" >/dev/null 2>&1 || true

# ---------------------------------------------------------------- model
if [ "$DOWNLOAD" = 1 ]; then
  echo "3/4 모델 내려받기 (2~4GB, 처음 한 번만)"
  "$VENV/bin/python" "$SRC/qwen.py" download
else
  echo "3/4 모델 내려받기 건너뜀 (앱을 처음 열 때 받습니다)"
fi

echo "4/4 완료"
echo
echo "  $APP"
echo "  Launchpad나 Spotlight(⌘+Space)에서 'Qwen3'로 열 수 있습니다. Dock에 끌어다 두세요."
echo "  지우기: ./build_app.sh --uninstall"
echo
read -r -p "지금 열까요? [Y/n] " ans || true
case "${ans:-y}" in [nN]*) ;; *) open "$APP" ;; esac
