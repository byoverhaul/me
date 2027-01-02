# RustFS Blog Asset Storage Runbook

This repository stores uploaded blog assets (Fieldbook `.svg` diagrams, post
covers, and `1200×630` Open Graph cards) on self-hosted RustFS (`rustfs/rustfs:1.1.0`).

The root [`docker-compose.yml`](../docker-compose.yml) intentionally does **not**
bundle RustFS. In production it connects to the VPS RustFS stack behind
`edge-traefik` at **`https://storage.byoverhaul.com`**; locally it connects to
the standalone `rustfs-server` Docker container on `http://localhost:9000`.

```text
Admin browser ──▶ POST /admin/api/assets ──▶ me-cms (validates + sanitizes SVG/raster)
                                                │ PutObject / DeleteObject (SigV4)
                                                ▼
                                     https://storage.byoverhaul.com (edge-traefik -> rustfs:9000)
                                     bucket: me-prod (VPS) / me-dev (local)
                                                ▲
Readers / OG  ──▶ GET /api/assets/:id/content   │
                  └─ 302 signed URL ────────────┘
                     (Cache-Control: public, max-age=3000)
```

## Security & Architecture Contract

1. **Bucket-scoped IAM credentials only:** Root RustFS credentials stay in
   `/home/ubuntu/rustfs/.env` on the VPS (Console accessible only over
   Tailscale VPN). Never copy root keys into `me/.env`; use the bucket-scoped
   IAM user (`me-prod` on VPS, `me-api` on local `me-dev`).
2. **Server-side validation before storage:** The CMS owner uploads raw bytes
   to `POST /admin/api/assets` (same-origin, protected by `OwnerGuard` + Origin
   check, bounded body read with 30-second timeout). The API verifies magic
   bytes, intrinsic dimensions (including EXIF orientation for JPEGs), and
   runs a strict XML/SVG allowlist tokenizer (decoding XML entities and CSS
   escapes, rejecting `<!DOCTYPE>`/`<!ENTITY>`, non-`<?xml?>` processing
   instructions, disallowed elements, `on*` event attributes, external/active
   URIs, and CSS `@import`/non-fragment `url()`) before writing to
   `assets/[<prefix>/]blog/<uuid>.<ext>`.
3. **Stable first-party URLs with signed redirects:** Posts store
   `/api/assets/<uuid>/content`. Public `GET`/`HEAD` requests verify the asset
   is in the `ready` state in SQLite and redirect (`302`) to a short-lived
   SigV4 URL on `STORAGE_PUBLIC_ENDPOINT` (`https://storage.byoverhaul.com` in
   production), with a 5-minute in-memory URL cache. `GET` redirects send
   `Cache-Control: public, max-age=3000`; `HEAD` redirects send
   `Cache-Control: no-store` so shared caches cannot overwrite a cached `GET`
   redirect's `Location` with a `HEAD`-signed URL. Signed redirects work
   identically whether the bucket is private or public-read for objects.
   - **Draft privacy model (capability URLs):** Any `ready` asset in SQLite—including
     images attached only to unpublished drafts—is served via its unguessable
     UUID v4 URL so editor previews work without extra auth hops. Do not share
     draft preview asset URLs externally if immediate revocation is required, as
     `GET` redirects remain browser-cacheable for 50 minutes.
4. **Atomic lifecycle & immediate/orphan cleanup:** New uploads insert in
   `uploading` state, become `ready` only after `PutObject` succeeds, and move
   to `deleting` immediately on failure. Post create/update/delete and
   `post_assets` reference sync run inside single SQLite transactions.
   - **Detached on save or post delete:** Removing an asset from a post and
     saving—or deleting the post—marks any newly unreferenced asset due
     immediately and purges it from RustFS and SQLite right after the
     transaction commits (best-effort, so a RustFS outage never fails a post
     save or delete).
   - **Discarded before save:** `DELETE /admin/api/assets/:id` (owner-only,
     same-origin) immediately deletes an unreferenced upload discarded in the
     editor and refuses still-referenced assets with `409 Conflict`, protecting
     saved/published posts from unsaved edits.
   - **Abandoned uploads & retry sweeper:** Unattached uploads that are never
     explicitly discarded keep a 7-day grace window (`assets.expires_at`). A
     startup and hourly sweeper atomically claims expired rows into `deleting`
     with a 5-minute lease before calling RustFS `DeleteObject`, eliminating
     concurrent-attach and duplicate-claim races and deferring failed keys with
     1-hour backoff so a single failing object cannot starve the queue.

## Production VPS Configuration (`~/me/.env`)

On the VPS, RustFS is deployed at `/home/ubuntu/rustfs/docker-compose.yml`
behind `edge-traefik` (`https://storage.byoverhaul.com`), with the Web Console
restricted to Tailscale VPN (`:9001`).

The scoped `me-prod` credentials live at `/home/ubuntu/rustfs/me-prod.env`
(`chmod 600`):

```dotenv
STORAGE_ENDPOINT=https://storage.byoverhaul.com
STORAGE_REGION=us-east-1
STORAGE_BUCKET=me-prod
STORAGE_FORCE_PATH_STYLE=true
STORAGE_ACCESS_KEY_ID=<scoped me-prod key>
STORAGE_SECRET_ACCESS_KEY=<scoped me-prod secret>
```

Append those variables to `~/me/.env` on the VPS (optionally adding
`STORAGE_PREFIX=production` if you want keys under `assets/production/blog/`
instead of `assets/blog/`). `STORAGE_PUBLIC_ENDPOINT` defaults to
`STORAGE_ENDPOINT`.

> Leave all `STORAGE_*` variables unset to run without asset uploads. Setting
> any one of them activates strict startup and `scripts/deploy.sh` validation.

## Local Development (`me-dev` on `rustfs-server`)

Local development uses the standalone `rustfs-server` container on
`http://localhost:9000` with a dedicated `me-dev` bucket and scoped `me-api`
IAM user (`me-dev-api` policy restricted to `me-dev` and `me-dev/assets/*`).

Example local `.env` entries:

```dotenv
STORAGE_ENDPOINT=http://localhost:9000
DOCKER_STORAGE_ENDPOINT=http://host.docker.internal:9000
STORAGE_PUBLIC_ENDPOINT=http://localhost:9000
STORAGE_REGION=us-east-1
STORAGE_FORCE_PATH_STYLE=true
STORAGE_ACCESS_KEY_ID=me-api
STORAGE_SECRET_ACCESS_KEY=<local me-api secret>
STORAGE_BUCKET=me-dev
STORAGE_PREFIX=local
```

When running `bun run dev:api` directly on the host, `STORAGE_ENDPOINT` is
used. When running `docker compose --profile dev up`, `api-dev` overrides
`STORAGE_ENDPOINT` with `DOCKER_STORAGE_ENDPOINT` so the container reaches the
host's RustFS while signing browser URLs for `STORAGE_PUBLIC_ENDPOINT`.

## Live Smoke Verification

Verify `PUT`, `HEAD`, signed `GET`/`HEAD`, anonymous bucket-listing `403`, and
`DELETE` against the configured RustFS bucket:

```bash
bun run --cwd api test:storage
```

## Operational Requirements

- **Direct-object defense-in-depth headers on `edge-traefik`:** Because
  `X-Content-Type-Options` on the CMS `302` redirect does not apply to the final
  RustFS response, attach a Traefik headers middleware to the
  `https://storage.byoverhaul.com` router in `/home/ubuntu/rustfs/docker-compose.yml`
  so direct top-level navigation to an `.svg` object stays sandboxed:
  ```yaml
  labels:
    - "traefik.http.middlewares.rustfs-security.headers.customResponseHeaders.X-Content-Type-Options=nosniff"
    - "traefik.http.middlewares.rustfs-security.headers.customResponseHeaders.Content-Security-Policy=default-src 'none'; style-src 'unsafe-inline'; sandbox"
    - "traefik.http.routers.rustfs-s3.middlewares=rustfs-security"
  ```
  (`bun run --cwd api test:storage` warns if either header is missing.)
- **Time synchronization:** Keep `systemd-timesyncd` or `chrony` active so
  SigV4 signatures do not fail due to clock skew.
- **Off-VPS backups:** Mirror `me-prod` daily to off-VPS storage after backing
  up `cms-data` (`/data/cms.sqlite`):
  ```cron
  30 3 * * * rclone copy rustfs:me-prod backup:me-prod-backup --fast-list
  ```
- **Disk monitoring:** Alert at 75% and 85% disk usage on `/home/ubuntu/rustfs/data`.
