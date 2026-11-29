#!/bin/sh
# CI's build without network (ticket 02) on Linux, like scripts/no-network.sb on macOS: only loopback. The build runs in
# a new network namespace with only its own loopback up (Turbopack talks to its loader processes there; any download
# fails). The prerender reads the database, whose port is on the runner's loopback, so a Unix socket carries that one
# port into the namespace (scripts/loopback-bridge.ts). sudo resets the environment: the build gets PATH and its flags.
set -eu
db=127.0.0.1:55432
if [ "${1:-}" = inside ]; then
  node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/loopback-bridge.ts "$db" "$2" &
  bridge=$!
  status=0
  pnpm build || status=$?
  kill "$bridge"
  exit "$status"
fi
sock=$(mktemp -u /tmp/atlas-db.XXXXXX)
node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/loopback-bridge.ts "$sock" "$db" &
bridge=$!
trap 'kill "$bridge"' EXIT
while [ ! -S "$sock" ]; do sleep 0.1; done
sudo unshare --net -- sh -c 'ip link set lo up &&
  exec sudo -u "$1" env "PATH=$2" NEXT_TELEMETRY_DISABLED=1 CI=true sh scripts/ci-build-offline.sh inside "$3"' \
  sh "$USER" "$PATH" "$sock"
