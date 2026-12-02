#!/usr/bin/env bash
# PlumbWS installer for Ubuntu / Debian-based Linux (x86_64).
#
#   ./install-desktop.sh                 install (uses release/*.AppImage if you built it,
#                                        otherwise downloads the latest release from GitHub)
#   ./install-desktop.sh path/to.AppImage   install a specific AppImage
#   ./install-desktop.sh --uninstall     remove the app (your notes are kept)
#
# Installs only for the current user. No sudo needed, except optionally once on
# Ubuntu 23.10+ to allow the app's security sandbox (the script asks).
set -euo pipefail
cd "$(dirname "$0")"

REPO="Abdelrahman-Abdellatif/plumbWs"
ASSET="PlumbWS-x86_64.AppImage"
APP_HOME="$HOME/.local/share/plumbws"
BIN_DIR="$APP_HOME/app"
ICON_DIR="$HOME/.local/share/icons/hicolor"
DESK="$HOME/.local/share/applications/plumbws.desktop"
PROFILE="/etc/apparmor.d/plumbws"

say() { printf '\033[1;35m▸\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!\033[0m %s\n' "$*"; }

if [ "${1:-}" = "--uninstall" ]; then
  rm -rf "$APP_HOME" "$DESK" "$ICON_DIR/512x512/apps/plumbws.png" "$ICON_DIR/scalable/apps/plumbws.svg"
  rm -f "$HOME/Applications/PlumbWS.AppImage"
  [ -f "$PROFILE" ] && warn "An AppArmor profile is still at $PROFILE (remove with: sudo rm $PROFILE && sudo systemctl reload apparmor)"
  say "PlumbWS removed. Your work in Documents/PlumbWS was kept."
  exit 0
fi

if [ "$(uname -m)" != "x86_64" ]; then
  warn "This installer supports x86_64 (64-bit Intel/AMD) only. Use the browser version instead (see README)."
  exit 1
fi

# 1. Find or download the AppImage ------------------------------------------
SRC="${1:-}"
if [ -z "$SRC" ]; then SRC=$(ls -t release/*.AppImage 2>/dev/null | head -1 || true); fi
TMP=""
if [ -z "$SRC" ]; then
  say "Downloading the latest PlumbWS release…"
  TMP=$(mktemp -d)
  SRC="$TMP/$ASSET"
  if command -v curl >/dev/null; then curl -fL --progress-bar -o "$SRC" "https://github.com/$REPO/releases/latest/download/$ASSET"
  else wget -q --show-progress -O "$SRC" "https://github.com/$REPO/releases/latest/download/$ASSET"; fi
fi
[ -f "$SRC" ] || { warn "AppImage not found: $SRC"; exit 1; }
SRC=$(realpath "$SRC")
chmod +x "$SRC"

# 2. Unpack it (works without FUSE/libfuse2, so also on Ubuntu 22.04) -----------
say "Installing into $APP_HOME …"
WORK=$(mktemp -d)
( cd "$WORK" && "$SRC" --appimage-extract >/dev/null )
mkdir -p "$APP_HOME"
rm -rf "$BIN_DIR.new"
mv "$WORK/squashfs-root" "$BIN_DIR.new"
rm -rf "$BIN_DIR"
mv "$BIN_DIR.new" "$BIN_DIR"
rm -rf "$WORK" ${TMP:+"$TMP"}
EXE="$BIN_DIR/plumbws"

# 3. Sandbox on Ubuntu 23.10+ ------------------------------------------------------
FLAGS=""
RESTRICT=$(cat /proc/sys/kernel/apparmor_restrict_unprivileged_userns 2>/dev/null || echo 0)
if [ "$RESTRICT" = "1" ] && [ ! -f "$PROFILE" ]; then
  echo
  warn "This Ubuntu blocks the security sandbox that apps like PlumbWS use (Ubuntu 23.10+ default)."
  echo "   Recommended: allow it for PlumbWS only with a small AppArmor rule (needs your password once)."
  read -r -p "   Add the AppArmor rule now? [Y/n] " ans || ans="n"
  if [ -z "$ans" ] || [[ "$ans" =~ ^[Yy] ]]; then
    sudo tee "$PROFILE" >/dev/null <<APPARMOR
abi <abi/4.0>,
include <tunables/global>

profile plumbws $EXE flags=(unconfined) {
  userns,
  include if exists <local/plumbws>
}
APPARMOR
    sudo apparmor_parser -r "$PROFILE" && say "AppArmor rule added."
  else
    FLAGS="--no-sandbox"
    warn "OK — PlumbWS will start with --no-sandbox (it only loads its own local files)."
  fi
fi

# 4. Icon + app-menu entry -------------------------------------------------------
mkdir -p "$ICON_DIR/512x512/apps" "$ICON_DIR/scalable/apps" "$(dirname "$DESK")"
[ -f build/icon.png ] && cp build/icon.png "$ICON_DIR/512x512/apps/plumbws.png"
[ -f public/favicon.svg ] && cp public/favicon.svg "$ICON_DIR/scalable/apps/plumbws.svg"
[ -f "$BIN_DIR/plumbws.png" ] && [ ! -f build/icon.png ] && cp "$BIN_DIR/plumbws.png" "$ICON_DIR/512x512/apps/plumbws.png"
cat > "$DESK" <<DESKTOP
[Desktop Entry]
Type=Application
Name=PlumbWS
GenericName=Notes, Diagrams & Study
Comment=Free offline workspace for notes, diagrams, planning and studying
Exec="$EXE" $FLAGS %U
Icon=plumbws
Terminal=false
Categories=Office;Education;Graphics;
StartupWMClass=plumbws
Keywords=notes;diagram;whiteboard;study;flashcards;kanban;eraser;
DESKTOP
chmod +x "$DESK"
update-desktop-database "$HOME/.local/share/applications" >/dev/null 2>&1 || true
gtk-update-icon-cache -f "$ICON_DIR" >/dev/null 2>&1 || true
# Older versions installed to ~/Applications/PlumbWS.AppImage. GNOME may still have that
# path cached (dock, app grid) until you log out, so point it at the new app instead.
if [ -e "$HOME/Applications/PlumbWS.AppImage" ] || [ -L "$HOME/Applications/PlumbWS.AppImage" ]; then
  ln -sfn "$EXE" "$HOME/Applications/PlumbWS.AppImage"
fi

echo
say "PlumbWS is installed! Press the Super (Windows) key and type: PlumbWS"
say "Your work is saved in: $HOME/Documents/PlumbWS (change it inside the app)"
say "If PlumbWS was open, close it and open it again to use the new version."
