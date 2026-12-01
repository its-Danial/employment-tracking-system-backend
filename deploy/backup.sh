#!/bin/sh
# Dumps the database and the stored documents into BACKUP_DIR (default ~/ets/backups) and
# deletes copies older than KEEP_DAYS. Run from cron on the server, see README.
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

docker run --rm -v employment-tracking-system_storage:/s:ro postgres:16-alpine \
  tar czf - -C /s . > "$dest/storage-$stamp.tgz.part"
mv "$dest/storage-$stamp.tgz.part" "$dest/storage-$stamp.tgz"

find "$dest" -type f \( -name 'db-*.dump' -o -name 'storage-*.tgz' -o -name '*.part' \) -mtime +"$keep" -delete

echo "$(date -u +%FT%TZ) backup ok: db-$stamp.dump storage-$stamp.tgz"
