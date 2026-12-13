# Production deploy (droplet)

The droplet runs the API, the worker and a small Redis from
`deploy/docker-compose.yml`. Mongo is on Atlas; label photos are in a
DigitalOcean Space. Caddy on the host terminates HTTPS.

The image is built by `.github/workflows/image.yml` on every push to `main`
that touches the API, and pushed to `ghcr.io/kdj309/scanbasket-api`
(`latest` and the commit SHA).

## Settings: `deploy/.env` on the droplet

Start from `apps/api/.env.example`. Never commit this file. Production values
that differ from local dev:

```
NODE_ENV=production
TRUST_PROXY=loopback, uniquelocal
MONGODB_URI=<Atlas URI ending in /scanbasket>
# REDIS_URL is set by docker-compose.yml (the bundled Redis).
S3_ENDPOINT=https://sgp1.digitaloceanspaces.com
S3_REGION=us-east-1
S3_FORCE_PATH_STYLE=false
S3_BUCKET=scanbasketlabels
VISION_PROVIDER=tiered
PUSH_PROVIDER=expo
```

`chmod 600 deploy/.env`.

## Caddy

Add to `/etc/caddy/Caddyfile`, then `caddy validate` and `systemctl reload caddy`:

```
api.scanbasket.in {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000
}
```

## Pulling the image

GHCR packages are private by default. Once on the droplet, log in with a
GitHub token that has only `read:packages`:

```
docker login ghcr.io -u kdj309
```

## Deploy / update

```
docker compose pull
docker compose up -d
curl -s https://api.scanbasket.in/health
```

Roll back: `IMAGE_TAG=<older sha> docker compose up -d`.

## Data

The catalogue, rule sets, personalization rules and explainers were copied
from local into Atlas. `NODE_ENV=production` skips the dev seed. After
changing explainer text, re-seed with
`docker compose run --rm api node dist/admin/seed-rule-explainers.js`.

## Website (scanbasket.in)

The privacy policy and account-deletion pages are static files in `site/`,
served by Caddy from `/var/www/scanbasket`. Google Play links to
`/privacy/` and `/delete-account/`, and the app opens `/privacy/`.

Upload from the repo root:

```
rsync -rlptv --delete --exclude .DS_Store -e "ssh -i ~/.ssh/do_droplet" site/ root@165.232.178.117:/var/www/scanbasket/
```

Caddy:

```
scanbasket.in {
	root * /var/www/scanbasket
	encode zstd gzip
	file_server
}

www.scanbasket.in {
	redir https://scanbasket.in{uri} permanent
}
```
