# Deploy

Postgres, the API and the app on one machine with Docker. Companies are created on
`/platform`; tick "Fill with sample data" for a demo company that can be reset any time.
Clone `backend` and `frontend` side by side, then from this folder:

```sh
./setup-env.sh                  # once, writes .env with random secrets
docker compose up -d --build
```

Locally, open http://localhost:8080/platform with `PLATFORM_ADMIN_KEY` from `.env`, create a
company, then use it at `http://<subdomain>.localhost:8080`.

Back up `.env`. Its APP_KEY decrypts the stored passports and documents.

Emails (password reset, sign-up, welcome) need the SMTP settings in `.env`, compose won't
start without them. Resend's free tier works: verify the domain there, then use its SMTP details.

## On a server

On any small Linux VM (Oracle Cloud's free tier works):

1. Point the company hosts (or `*.<domain>`) at the server.
2. In `.env`, set `APP_HOSTS` to those hosts without `http://`, `APP_URL`, `HTTP_PORT=80`, `HTTPS_PORT=443` and `ACME_EMAIL`. Caddy then gets the certificates.
3. Only open ports 80, 443 and SSH.

Add each new company's host to `APP_HOSTS` and run `docker compose up -d web`.

## Behind a Cloudflare Tunnel (no open ports)

How it runs now, on a free Oracle VM. `cloudflared` sends `*.<domain>` to `localhost:8080`, so in
`.env`:

- `APP_HOSTS=http://localhost, http://*.localhost, http://*.<domain>` (plain http, Cloudflare does HTTPS)
- `BIND_ADDRESS=127.0.0.1`, so only this machine can open the port
- `PLATFORM_HOST=ets-admin.<domain>` to reach `/platform` from outside. It's blocked on company hosts.

A new company only needs its DNS record:
`cloudflared tunnel route dns employment-tracking-system <subdomain>.<domain>`.

## Day to day

From my Mac, after committing both repos. It builds the images here (the server has 1 GB of
memory), backs up the server, copies the images over SSH and restarts the stack there:

```sh
./deploy.sh ubuntu@<server> ~/.ssh/<key>
```

On the server, in `~/ets/deploy`:

```sh
docker compose logs -f api
docker compose exec api node ace demo:reset <subdomain> --force                # demo companies only
```

## Backups

`backup.sh` dumps the database into `~/ets/backups` (14 days) and copies new documents into
`~/ets/backups/storage`, one copy that only grows. Server crontab:

```sh
0 23 * * * $HOME/ets/deploy/backup.sh >> $HOME/ets/backups/backup.log 2>&1
30 23 * * * cd $HOME/ets/deploy && docker compose exec -T api node ace prune >> $HOME/ets/backups/prune.log 2>&1
*/5 * * * * docker ps -q --filter health=unhealthy | xargs -r docker restart >/dev/null
```

`pull-backups.sh user@host [ssh key]` copies them to `backups/` next to the two repos on my Mac
(30 days), daily from a LaunchAgent, and shows a notification if the pull fails or the newest
dump is over 36 hours old. `.env` isn't in the backups, keep it in a password manager.

## Rebuilding the server

1. New Ubuntu VM: 2 GB swap, Docker, then `scp` this folder and `.env` to `~/ets/deploy`.
2. Restore the newest dump: `docker compose up -d db`, then
   `docker compose exec -T db pg_restore -U ets -d ets --clean --if-exists --no-owner < db-<time>.dump`.
3. Copy `backups/storage/` into the `employment-tracking-system_storage` volume (owner uid 1000).
4. `./deploy.sh` from the Mac, then install `cloudflared` with the tunnel credentials and stop the old one.
