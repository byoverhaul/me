# RustFS Blog Asset Storage Runbook

This repository stores uploaded blog assets (Fieldbook `.svg` diagrams, post
covers, and `1200×630` Open Graph cards) on any S3-compatible object store. In
production it targets the **shared self-hosted RustFS VPS** (the same isolated
multi-project topology used by `stacklane` and `seeya-id`).

The root [`docker-compose.yml`](../docker-compose.yml) intentionally does **not**
bundle RustFS. Storage runs independently on its own VPS (or standalone local
container during development).

```text
Admin browser ──▶ POST /admin/api/assets ──▶ me-cms (validates + sanitizes SVG/raster)
                                                │ PutObject / DeleteObject (SigV4)
                                                ▼
                                     Caddy :443 (@me_app: remote_ip + /me-prod/*)
                                                │
                                                ▼
                                     RustFS 127.0.0.1:9000 (bucket: me-prod)
                                                ▲
Readers / OG ───▶ GET /api/assets/:id/content   │
                  └─ 302 signed URL ────────────┴─▶ Caddy :443 ─▶ nginx gateway :9080
                     (media.byoverhaul.com)                       (signed assets/ only)
```

## Security & Architecture Contract

1. **Bucket-scoped IAM credentials only:** The storage VPS owns root RustFS
   keys (`RUSTFS_ACCESS_KEY` / `RUSTFS_SECRET_KEY`). Never place root keys in
   `me/.env`; provision a dedicated `me-prod-api` user restricted to `me-prod`.
2. **Server-side validation before storage:** The CMS owner uploads raw bytes
   to `POST /admin/api/assets` (same-origin, protected by `OwnerGuard` + Origin
   check). The API verifies magic bytes, intrinsic dimensions, and strict SVG
   hygiene (rejecting `<script>`, `on*=` handlers, `<foreignObject>`,
   `javascript:`, external `http(s)` references, and `<!ENTITY>`) before calling
   `PutObject` into `assets/<prefix>/blog/<uuid>.<ext>`.
3. **Stable first-party URLs with signed redirects:** Posts store
   `/api/assets/<uuid>/content`. Public `GET`/`HEAD` requests verify the asset
   exists in SQLite and redirect (`302`) to a short-lived SigV4 URL on the
   isolated media origin (`media.byoverhaul.com`), with a 5-minute in-memory
   signed URL cache and `Cache-Control: public, max-age=3000`.
4. **Orphan cleanup:** Unattached uploads and assets detached from edited or
   deleted posts enter a 7-day grace window (`assets.expires_at`). An hourly
   sweeper deletes expired unreferenced objects from RustFS and SQLite.

## Onboarding `me` on the Shared RustFS VPS

On the storage VPS (for example `/srv/storage/`), add a dedicated hostname
(`media.byoverhaul.com`) and bucket (`me-prod`) alongside existing projects.

### 1. Caddy site block

Add a site block to the storage VPS `Caddyfile` (pass `ME_MEDIA_HOST`,
`ME_APP_IPS`, and `ME_BUCKET=me-prod` in the storage VPS `.env`):

```caddyfile
{$ME_MEDIA_HOST} {
	# me-cms API (PutObject, HeadObject, DeleteObject) with bucket-scoped SigV4 key.
	@me_app {
		remote_ip {$ME_APP_IPS}
		path /{$ME_BUCKET} /{$ME_BUCKET}/*
	}
	handle @me_app {
		reverse_proxy 127.0.0.1:{$STORAGE_HOST_PORT}
	}

	# All browser and social crawler reads go through the signed-URL nginx allowlist.
	handle {
		reverse_proxy 127.0.0.1:{$STORAGE_GATEWAY_PORT}
	}
}
```

### 2. Nginx gateway SVG defense-in-depth

The shared `nginx.conf` browser allowlist already restricts reads to signed
`GET`/`HEAD` requests under `/<bucket>/assets/...` and sets
`X-Content-Type-Options: nosniff`. Because `me` serves standalone `.svg`
diagrams, add an SVG-scoped CSP header inside `nginx.conf`:

```nginx
map $uri $storage_csp {
	default "";
	"~*\.svg$" "default-src 'none'; style-src 'unsafe-inline'";
}

# Inside server { ... }:
add_header Content-Security-Policy $storage_csp always;
```

### 3. Provision bucket & scoped IAM user

Create `projects/me-prod.env` on the storage VPS (`chmod 600`):

```dotenv
BUCKET=me-prod
API_ACCESS_KEY_ID=me-prod-api
API_SECRET_ACCESS_KEY=<openssl rand -hex 32>
ALLOWED_ORIGINS=https://byoverhaul.com
```

Run the shared idempotent provisioning script inside the `rustfs` container:

```bash
docker compose exec -T --env-file projects/me-prod.env rustfs sh -s < provision-project.sh
```

The IAM policy must grant `s3:ListBucket` on `arn:aws:s3:::me-prod` (so
`HeadObject` returns `404` instead of `403` for missing keys) and
`s3:GetObject`, `s3:PutObject`, `s3:DeleteObject` on
`arn:aws:s3:::me-prod/assets/*`.

## App Server Configuration (`~/me/.env`)

Leave all `STORAGE_*` variables unset to run without asset uploads. Setting any
one of them activates strict startup and deploy-time validation via
`scripts/deploy.sh`.

### Production (`~/me/.env` on the app VPS)

```dotenv
STORAGE_ENDPOINT=https://media.byoverhaul.com
STORAGE_PUBLIC_ENDPOINT=https://media.byoverhaul.com
STORAGE_REGION=us-east-1
STORAGE_ACCESS_KEY_ID=me-prod-api
STORAGE_SECRET_ACCESS_KEY=<same secret provisioned on the storage VPS>
STORAGE_BUCKET=me-prod
STORAGE_PREFIX=production
```

### Local development (against standalone host RustFS)

```dotenv
STORAGE_ENDPOINT=http://127.0.0.1:9000
DOCKER_STORAGE_ENDPOINT=http://host.docker.internal:9000
STORAGE_PUBLIC_ENDPOINT=http://localhost:9080
STORAGE_REGION=us-east-1
STORAGE_ACCESS_KEY_ID=me-dev-api
STORAGE_SECRET_ACCESS_KEY=<dev secret>
STORAGE_BUCKET=me-dev
STORAGE_PREFIX=local
```

When running `bun run dev:api` directly on the host, `STORAGE_ENDPOINT` is
used. When running `docker compose --profile dev up`, `api-dev` overrides
`STORAGE_ENDPOINT` with `DOCKER_STORAGE_ENDPOINT` so the container reaches the
host's RustFS while signing browser URLs for `STORAGE_PUBLIC_ENDPOINT`.

## Live Smoke Verification

After provisioning `me-dev` (or `me-prod`), verify PUT, HEAD, signed GET/HEAD,
unsigned `403` rejection, and DELETE against the live RustFS instance:

```bash
bun run --cwd api test:storage
```

## Operational Requirements

- **Time synchronization:** Keep `systemd-timesyncd` or `chrony` active on both
  the app VPS and storage VPS; SigV4 rejects skewed clocks.
- **Off-VPS backups:** Mirror `me-prod` daily to off-VPS storage after backing
  up `cms-data` (`/data/cms.sqlite`):
  ```cron
  30 3 * * * rclone copy rustfs:me-prod backup:me-prod-backup --fast-list
  ```
- **Disk monitoring:** Alert at 75% and 85% usage on the storage VPS volume.
