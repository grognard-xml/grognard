#!/bin/sh
# Add the Grognard pacman repository to this machine (the Arch counterpart of
# what the .deb's postinst does for apt). Served at
#   https://github.com/grognard-xml/grognard/releases/download/arch-repo/setup.sh
#
#   curl -fsSL https://github.com/grognard-xml/grognard/releases/download/arch-repo/setup.sh | sudo sh
#   sudo pacman -Syu grognard-bin
#
# It (1) imports the Grognard archive key into pacman's keyring and locally
# signs it, and (2) appends a [grognard] section to /etc/pacman.conf. It is
# idempotent, never edits an existing [grognard] section, and refuses to run
# if anything fails. Read it before piping it into a shell.
#
# Undo: remove the [grognard] section from /etc/pacman.conf and run
#   pacman-key --delete <fingerprint>   (printed below)

set -eu

# Everything lives on a rolling GitHub release (Pages is too small for it).
SERVER="https://github.com/grognard-xml/grognard/releases/download/arch-repo"
KEY_URL="https://github.com/grognard-xml/grognard/releases/download/arch-repo/grognard-archive-key.asc"
CONF="/etc/pacman.conf"

if [ "$(id -u)" -ne 0 ]; then
  echo "setup.sh: run as root (pipe into 'sudo sh')." >&2
  exit 1
fi
for tool in pacman-key curl gpg; do
  command -v "$tool" >/dev/null 2>&1 || { echo "setup.sh: $tool is required." >&2; exit 1; }
done
[ "$(uname -m)" = "x86_64" ] || { echo "setup.sh: Grognard publishes x86_64 packages only." >&2; exit 1; }

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
curl -fsSL "$KEY_URL" -o "$tmp/grognard.asc"

# Primary key fingerprint (the CI signing key is a subkey of it).
fpr="$(gpg --batch --with-colons --show-keys "$tmp/grognard.asc" | awk -F: '/^fpr:/ { print $10; exit }')"
[ -n "$fpr" ] || { echo "setup.sh: could not read the key fingerprint." >&2; exit 1; }

pacman-key --add "$tmp/grognard.asc"
pacman-key --lsign-key "$fpr"
echo "setup.sh: trusted Grognard archive key $fpr" >&2

if grep -q '^\[grognard\]' "$CONF"; then
  echo "setup.sh: [grognard] already present in $CONF; leaving it unchanged." >&2
else
  cat >> "$CONF" <<EOF

[grognard]
SigLevel = Required DatabaseRequired
Server = $SERVER
EOF
  echo "setup.sh: added [grognard] to $CONF." >&2
fi

echo "setup.sh: done. Install with: sudo pacman -Syu grognard-bin" >&2
