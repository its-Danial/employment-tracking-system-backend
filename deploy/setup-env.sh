#!/bin/sh
# Creates deploy/.env from .env.example with fresh random secrets. Never overwrites an
# existing .env, its APP_KEYs are needed to read the data that's already encrypted.
set -e
cd "$(dirname "$0")"

if [ -f .env ]; then
  echo ".env already exists, leaving it untouched."
  exit 0
fi

secret() { openssl rand -base64 48 | tr -d '/+=\n' | cut -c1-48; }

sed \
  -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(secret)|" \
  -e "s|^DEMO_APP_KEY=.*|DEMO_APP_KEY=$(secret)|" \
  -e "s|^STAGING_APP_KEY=.*|STAGING_APP_KEY=$(secret)|" \
  -e "s|^STAGING_PLATFORM_ADMIN_KEY=.*|STAGING_PLATFORM_ADMIN_KEY=$(secret)|" \
  -e "s|^MONITORING_SECRET=.*|MONITORING_SECRET=$(secret)|" \
  .env.example > .env
chmod 600 .env

echo "Created deploy/.env with new secrets. Back it up somewhere safe (not in git)."
