#!/bin/sh
# Copies the server's backups to this machine, so they survive losing the server.
# Usage: ./pull-backups.sh user@host [ssh key]. Keeps local copies for KEEP_DAYS (default 30).
set -eu

host=$1
key=${2:-$HOME/.ssh/id_ed25519}
dest=${BACKUP_DIR:-$HOME/Backups/ets-production}
keep=${KEEP_DAYS:-30}
umask 077
mkdir -p "$dest"

# --exclude keeps a backup that is still being written from being copied half done
rsync -a --exclude '*.part' -e "ssh -i $key -o BatchMode=yes -o ConnectTimeout=20" \
  "$host:ets/backups/" "$dest/"

find "$dest" -type f \( -name 'db-*.dump' -o -name 'storage-*.tgz' \) -mtime +"$keep" -delete

echo "$(date -u +%FT%TZ) pulled to $dest, latest: $(ls -t "$dest" | grep '^db-' | head -1)"
