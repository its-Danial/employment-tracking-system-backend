# Deploy

Demo (sample data, can be reset) and staging (starts empty, like production) on one machine
with Docker. Clone `backend` and `frontend` side by side, then from this folder:

```sh
./setup-env.sh                  # once, writes .env with random secrets
docker compose up -d --build
docker compose exec api-demo node ace demo:reset --force
```

Locally:

- Demo: http://al-hazam.demo.localhost:8080
- Staging: http://al-hazam.staging.localhost:8080/platform

Back up `.env`. Its APP_KEYs decrypt the stored passports and documents.

## On a server

On any small Linux VM (Oracle Cloud's free tier works):

1. Point `*.demo.<domain>` and `*.staging.<domain>` at the server.
2. In `.env`, set the real hosts without `http://`, `HTTP_PORT=80`, `HTTPS_PORT=443` and `ACME_EMAIL`. Caddy then gets the certificates.
3. Only open ports 80, 443 and SSH.

When a new company is added on staging, add its host to `STAGING_HOSTS` and run
`docker compose up -d web`.

## Day to day

```sh
git -C ../../frontend pull && git -C .. pull && docker compose up -d --build   # update
docker compose logs -f api-staging
docker compose exec -T db pg_dump -U ets ets_staging | gzip > staging-$(date +%F).sql.gz
```

Staging backups also need the `staging-storage` volume (documents) and `.env`.
