#!/bin/sh
# Copies the server's backups to this machine, so they survive losing the server.
# Usage: ./pull-backups.sh user@host [ssh key]. Keeps local dumps for KEEP_DAYS (default 30).
# On a Mac it shows a notification when the pull fails or the newest dump is over 36 hours old,
# since nothing else would notice backups stopping.
set -u

host=$1
key=${2:-$HOME/.ssh/id_ed25519}
dest=${BACKUP_DIR:-$HOME/Backups/ets-production}
keep=${KEEP_DAYS:-30}
umask 077
mkdir -p "$dest"

alert() {
  echo "$(date -u +%FT%TZ) $1" >&2
  command -v osascript >/dev/null && osascript -e "display notification \"$1\" with title \"ETS backups\""
  exit 1
}

# --exclude keeps a backup that is still being written from being copied half done
rsync -a --exclude '*.part' -e "ssh -i $key -o BatchMode=yes -o ConnectTimeout=20" \
  "$host:ets/backups/" "$dest/" || alert "Couldn't copy the backups from $host"

find "$dest" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'storage-*.tgz' \) -mtime +"$keep" -delete

latest=$(ls -t "$dest" | grep '^db-' | head -1)
[ -n "$latest" ] || alert "No database backup found"
[ -z "$(find "$dest/$latest" -mmin +2160)" ] || alert "The newest database backup is over 36 hours old: $latest"

echo "$(date -u +%FT%TZ) pulled to $dest, latest: $latest"
