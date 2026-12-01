#!/bin/sh
# Dumps the database into BACKUP_DIR (default ~/ets/backups), keeping KEEP_DAYS of dumps, and
# copies new documents into BACKUP_DIR/storage. Run from cron on the server, see README.
# .env is not included: keep it somewhere else, its APP_KEY decrypts the documents.
set -eu

cd "$(dirname "$0")"
dest=${BACKUP_DIR:-$HOME/ets/backups}
keep=${KEEP_DAYS:-14}
stamp=$(date -u +%Y-%m-%dT%H%MZ)
umask 077
mkdir -p "$dest"

# Written under a temporary name so a failed run never leaves a half file that looks complete
docker compose exec -T db pg_dump -U ets -d ets -Fc > "$dest/db-$stamp.dump.part"
mv "$dest/db-$stamp.dump.part" "$dest/db-$stamp.dump"

# Documents never change once stored (each upload gets a new random name), so one copy that
# only gains new files is enough. A full copy every night would multiply storage by KEEP_DAYS.
# Files deleted in the app stay here, still encrypted.
mkdir -p "$dest/storage"
docker run --rm -v employment-tracking-system_storage:/s:ro -v "$dest/storage:/copy" \
  postgres:16-alpine cp -a -u /s/. /copy/

find "$dest" -maxdepth 1 -type f \( -name 'db-*.dump' -o -name 'storage-*.tgz' -o -name '*.part' \) \
  -mtime +"$keep" -delete

echo "$(date -u +%FT%TZ) backup ok: db-$stamp.dump, storage $(du -sh "$dest/storage" | cut -f1)"
