#!/bin/sh
# Runs on every container start: apply new migrations, then start the API.
# Migrations are safe to repeat, already applied ones are skipped.
set -e
node ace migration:run --force
exec node bin/server.js
