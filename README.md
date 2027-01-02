# Portfolio

A dark-themed personal portfolio with lightweight native scroll animations for [byoverhaul.com](https://byoverhaul.com).

Astro and Tailwind CSS serve the portfolio, the blog, and the admin UI from
`web/`. The NestJS API in `api/` handles CMS authentication, sessions, and blog
posts stored in SQLite. Both apps use TypeScript and install through the root
Bun workspace.

## Get started
Use [Bun](https://bun.sh) 1.4.4 or later as the JavaScript runtime. Run the
following commands from the repository root.

### Installation

```bash
bun install
```

### Development

```bash
bun dev
```

### Build

```bash
bun run build
```

### Preview production build

```bash
bun preview
```

### Lint

```bash
bun run lint
```

### Check

Run linting, TypeScript checks, web tests, API integration tests, and artifact verification for both publishing profiles.

```bash
bun run check
```

## CMS admin

Register a local GitHub OAuth app with the callback URL
`http://127.0.0.1:4321/admin/auth/github/callback` and leave wildcard matching
disabled. Set the app credentials in the root `.env`.

```bash
cp .env.example .env
bun run dev:api
```

Run `bun dev` in a second terminal. Open `http://127.0.0.1:4321/admin/` to
sign in. Astro serves the admin pages and proxies authentication and session
requests to NestJS. NestJS accepts only `CMS_GITHUB_OWNER_ID`, the numeric
account ID returned by GitHub. Sessions expire after eight hours or when the
API restarts.

Check `/healthz` for readiness. Run `bun run --cwd api test` to build and test the service with a simulated GitHub provider.

### Blog

Write posts from `/admin/`. The editor is [Tiptap](https://tiptap.dev)
with the StarterKit extensions (headings 2–4, lists, quotes, code, links, and
inline marks). A post is a draft, scheduled, published, or archived:

| From | Can become |
|------|------------|
| Draft | Published, scheduled |
| Scheduled | Draft (cancel), published |
| Published | Draft (unpublish), archived |
| Archived | Draft, published (restore) |

Only drafts and archived posts can be deleted. A scheduled post goes live at
its publish time without a background job. The slug locks once a post has been
public so its link keeps working.

The API validates the editor's JSON against the same StarterKit schema, allows
only `http`, `https`, `mailto`, site-relative, and in-page links, and renders
the HTML that readers get. In-article diagrams/images, post covers, and Open
Graph cards are uploaded through `/admin/api/assets`, verified (including strict
SVG hygiene), stored in self-hosted RustFS, and served via signed redirects from
`/api/assets/:id/content`. See [docs/STORAGE.md](docs/STORAGE.md) and
[docs/BLOG_ASSET_DESIGN.md](docs/BLOG_ASSET_DESIGN.md). In the editor, paste or
drop image files into the post to add them; each one asks for alt text before it
uploads. Images inside pasted web content are left out, because posts can only use
uploaded images. Drag the right edge of an image to resize it, or
set its width in the image dialog. Pick a code block's language beside its
toolbar button, or type it after the opening backticks, as in ` ```ts `; every
theme colors code that names one. Readers see the language above each block, with
a button that copies the code. If you add Tiptap
extensions, add them to both
[`api/src/posts/post-extensions.ts`](api/src/posts/post-extensions.ts) and
[`web/src/admin/posts/editor-extensions.ts`](web/src/admin/posts/editor-extensions.ts).

Posts live in one SQLite file: `api/data/cms.sqlite` locally (ignored by Git)
and the `cms-data` Docker volume in production. Migrations run on API start.

Public `/blog/` pages render on demand in the apex profile, so publishing needs
no rebuild. With `bun dev`, Astro renders them itself and reads posts from
`CMS_API_TARGET`. The GitHub Pages profile has no blog.

### AI drafts over MCP

AI agents can save blog drafts through the [MCP](https://modelcontextprotocol.io)
endpoint at `/mcp`. They can list and read posts, create drafts, and edit
drafts. They cannot publish, schedule, or delete, and cannot change a post that
is not a draft. Review each draft in `/admin/`, then edit, schedule, or publish
it there.

Agents write Markdown with the formatting the editor supports. Tables, images,
task lists, and HTML are rejected with an explanation. Add images in the admin;
after that, agents can still edit the draft's title, slug, and excerpt but not
its body.

1. Generate a token and its hash:

   ```bash
   token=$(openssl rand -hex 32)
   echo "Token: $token"
   printf %s "$token" | sha256sum | cut -d' ' -f1
   ```

2. Set `CMS_MCP_TOKEN_SHA256` to the hash in `.env` and recreate the API. Keep
   the token itself in your password manager. For zero-downtime rotation, set a
   comma-separated list of hashes (up to 4), switch clients to the new token,
   then remove the old hash. To revoke access completely, clear the variable.
3. Connect an agent, for example Claude Code. Locally, use
   `http://127.0.0.1:3000/mcp` with `bun run dev:api`.

   ```bash
   claude mcp add --scope user --transport http byoverhaul-blog \
     https://byoverhaul.com/mcp --header "Authorization: Bearer $token"
   ```

The token can read every post, including unpublished ones. Clients that only
support OAuth sign-in cannot connect.

## Site themes

The site can hold several complete designs and switch between them without a
code change or deploy. Open `/admin/appearance/`, preview a theme, and select
**Make live**. The home page follows within about six seconds; blog pages a
visitor already loaded can take a minute.

Every build contains every theme, and the CMS stores which one is live. nginx
picks the static home and 404 pages, and the blog server picks `/blog`. If the
CMS is down, both keep the theme they last saw. Without one they use
`DEFAULT_SITE_THEME`.

### Add a theme

1. Create `web/src/themes/<id>/` with `Home.astro`, `NotFound.astro`,
   `BlogIndex.astro`, and `BlogPost.astro`. Use
   [`terminal`](web/src/themes/terminal) as the reference for metadata,
   structured data, and blog status codes.
2. Give it its own components and stylesheet, and import nothing from another
   theme. With Tailwind, limit scanning to the theme's folder with
   `@import 'tailwindcss' source('../')`. `shared/tokens.css` belongs to
   `terminal`, so define new colors inside the theme.
3. Use `publishedPathname(Astro.url.pathname)` for canonical links and
   navigation state, because pages render under `/themes/<id>/`.
4. Add it to [`web/src/themes/index.ts`](web/src/themes/index.ts) and deploy
   once. The live theme does not change until you switch it.
5. Save a 1120 × 700 screenshot of its home page as
   `web/src/admin/appearance/previews/<id>.webp`, so the admin can show it.

Previews at `/themes/<id>/` are marked `noindex` but are public. Links inside a
preview lead to the live theme. The GitHub Pages profile has no CMS and always
uses the default theme.

## Environment variables

Copy `.env.example` and adjust values for your target environment:

```bash
cp .env.example .env
```

| Variable | Description | Default |
|----------|-------------|---------|
| `PUBLISHING_PROFILE` | Named publishing target: `apex` or `github-pages` | `apex` |
| `DOMAIN` | Domain name (used in deployment config) | — |
| `CMS_ORIGIN` | Origin used for CMS cookies, callback URL, and request origin checks | — |
| `CMS_GITHUB_CLIENT_ID` | Client ID of the GitHub OAuth app | — |
| `CMS_GITHUB_CLIENT_SECRET` | Client secret of the GitHub OAuth app | — |
| `CMS_GITHUB_OWNER_ID` | Numeric ID of the single GitHub account allowed to sign in | — |
| `CMS_MCP_TOKEN_SHA256` | SHA-256 hash(es) (comma-separated, up to 4) of the token(s) AI agents use to save drafts through `/mcp` (empty disables it) | — |
| `CMS_API_TARGET` | Internal API origin for the Astro development proxy and the blog server | `http://127.0.0.1:3000` |
| `CMS_DATABASE_PATH` | SQLite file for blog posts when the API runs outside Docker | `data/cms.sqlite` in `api/` |
| `GITHUB_CONTRIBUTIONS_TOKEN` | Optional fine-grained GitHub token with public repository read access for the contribution calendar | — |
| `STORAGE_ENDPOINT` | Optional internal RustFS/S3 origin for blog asset uploads and deletion (leave all `STORAGE_*` empty to disable uploads) | — |
| `DOCKER_STORAGE_ENDPOINT` | Optional Docker dev override for `STORAGE_ENDPOINT` (e.g. `http://host.docker.internal:9000`) | `STORAGE_ENDPOINT` |
| `STORAGE_PUBLIC_ENDPOINT` | Browser-facing origin signed into asset `GET`/`HEAD` redirects (must be HTTPS when `CMS_ORIGIN` is HTTPS) | `STORAGE_ENDPOINT` |
| `STORAGE_REGION` | S3 signing region for RustFS | `us-east-1` |
| `STORAGE_FORCE_PATH_STYLE` | Use path-style S3 bucket URLs (`true` for RustFS) | `true` |
| `STORAGE_ACCESS_KEY_ID` | Bucket-scoped IAM access key ID (never RustFS root keys) | — |
| `STORAGE_SECRET_ACCESS_KEY` | Bucket-scoped IAM secret access key | — |
| `STORAGE_BUCKET` | Bucket name (e.g. `me-prod` on VPS or `me-dev` locally) | — |
| `STORAGE_PREFIX` | Optional environment key prefix inside the bucket (e.g. `local` or `production`) | — |

An omitted `PUBLISHING_PROFILE` builds the apex site at `https://byoverhaul.com/`. Use `PUBLISHING_PROFILE=github-pages` to verify compatibility with `https://byoverhaul.github.io/me/`. Unknown names fail during Astro configuration.

GitHub Pages is a build-compatibility target only; this repository does not deploy it.

### GitHub contribution activity

To enable the heatmap on the apex portfolio, create a fine-grained GitHub
personal access token with **Public repositories** access and leave additional
permissions unset. Add it as `GITHUB_CONTRIBUTIONS_TOKEN` in the root `.env`
for local development or the project's `.env` on the VPS, then restart the API.
The heatmap and streaks use GitHub's profile calendar, including anonymized
private activity when GitHub's **Private contributions** profile setting is enabled.
The API fetches daily counts and activity levels with one query, caches the
calendar for an hour, and can serve the last successful response for up to 24
hours. The cache starts empty after an API restart. The portfolio links to the
GitHub profile when contribution data is unavailable.

## Docker

### Development with Compose

Copy `.env.example` to the root `.env` and fill in the local GitHub OAuth
credentials described above. From the repository root, run this with Docker
Compose 2.24 or newer.

```bash
docker compose --profile dev up --build --watch
```

Open Astro at `http://127.0.0.1:4321/` and the CMS at
`http://127.0.0.1:4321/admin/`. The dev container mounts `web/src`, `web/public`,
and `shared` from your checkout so Astro updates the browser when you save a
frontend edit. Frontend live reload also works with
`docker compose --profile dev up -d --build`.

Compose Watch rebuilds the API when its source changes, restarts Astro for web
config changes, and rebuilds images after dependency changes. Both services use
the project's default Docker network. Restart the command after editing `.env`.

### Build production images locally

Build and run the production web image locally.

```bash
docker build -f web/Dockerfile \
  --build-arg PUBLISHING_PROFILE=apex \
  -t me .

docker run -p 8080:80 me
```

The site will be available at `http://localhost:8080`. Build the CMS image from the same workspace with `docker build -f api/Dockerfile -t me-cms .`, and the blog server with `docker build -f web/Dockerfile --target server -t me-blog .`.

## Deployment

On pushes to `main`, the [GitHub Actions workflow](.github/workflows/publish.yml)
runs the root checks and builds, publishes the web, CMS, and blog GHCR images
with the same commit SHA, then sends the Compose file and [deploy script](scripts/deploy.sh) to the
VPS over SSH.

The script uses the `prod` profile in [`docker-compose.yml`](docker-compose.yml).
It reuses the portfolio web container's Compose project name, or uses `me` on a
fresh VPS. It pulls the SHA-tagged images and runs the API's configuration
check before stopping any running services. It then stops the legacy `cms`
service in the `me-cms` project, if active, and waits for the new health checks.

Traefik sends `/blog` to the blog server and everything else to nginx. Both
reach the API over the project's private `cms` network, and a deploy starts them
once the API is healthy. Blog posts
live in the `cms-data` volume; back it up, because it holds the only copy.
If startup fails during migration, the script stops the new API and restarts the
legacy CMS if it was running.

### First production deploy

1. Confirm that the GitHub Actions secrets `SSH_HOST`, `SSH_USER`, and `SSH_KEY`
   connect to the VPS. The SSH user needs Docker access, Compose 2.24 or newer,
   Bash, and `flock`. Confirm that it can pull
   `ghcr.io/byoverhaul/me`, `ghcr.io/byoverhaul/me-cms`, and
   `ghcr.io/byoverhaul/me-blog`.
2. Confirm that Traefik is running on the external Docker network `edge` with
   the `websecure` entry point and the `letsencrypt` certificate resolver.
3. Register a GitHub OAuth app with the exact callback URL
   `https://byoverhaul.com/admin/auth/github/callback` and keep wildcard
   matching disabled. Put the production `CMS_GITHUB_CLIENT_ID`,
   `CMS_GITHUB_CLIENT_SECRET`, and `CMS_GITHUB_OWNER_ID` (`157324525` for the
   portfolio owner) in the project root's `.env` on the VPS. Compose sets
   the production origin. Keep the file readable by the SSH user with mode
   `0600`. The workflow uses `~/me/.env` by default. If your project directory
   is elsewhere, set the GitHub Actions repository variable `ME_PROJECT_DIR`
   to its absolute path on the VPS.
4. After deployment, confirm all three containers are healthy with
   `docker ps --filter label=com.docker.compose.project=<project>`.
   Open the portfolio home page and `/blog/`, then visit `/admin/` and sign in
   and out as the owner to verify the production OAuth app.

### Roll back by SHA

Use a known-good commit SHA published for all images. On the VPS, run the
following from the project root that contains the production `.env` and has
the target commit available. Extract the Compose file and deploy script from
the same commit as the image tags so the runtime and health checks match.

```bash
(
  set -euo pipefail
  sha=REPLACE_WITH_COMMIT_SHA
  deploy_dir=$(mktemp -d)
  trap 'rm -rf "$deploy_dir"' EXIT
  git archive "$sha" docker-compose.yml scripts/deploy.sh | tar -xf - -C "$deploy_dir"
  ME_PROJECT_DIR="$PWD" "$deploy_dir/scripts/deploy.sh" "$sha"
)
```

The script uses the same VPS credentials for the rollback and waits for the
services to pass their health checks. Rolling back across a database migration
is not supported: the API refuses a database newer than its build. Verify the home page and owner sign-in
again after rollback.

## Content customization

| What | File |
|------|------|
| Professional identity, SEO copy, social links | [`web/src/lib/site.ts`](web/src/lib/site.ts) |
| Publishing profiles, URLs, and generated artifacts | [`web/src/lib/site-publishing.ts`](web/src/lib/site-publishing.ts) |
| Work experience | [`web/src/data/experience.ts`](web/src/data/experience.ts) |
| Projects | [`web/src/data/projects.ts`](web/src/data/projects.ts) |
| Skills | [`web/src/data/skills.ts`](web/src/data/skills.ts) |
| Project preview images | `web/public/{project-name}/` |
| Favicon / OG image | `web/public/` |

### Social links

Edit `socialLinks` in [`web/src/lib/site.ts`](web/src/lib/site.ts). Skill icons in the UI use [`simple-icons`](https://simpleicons.org/).

### Project preview images

Place images in `web/public/` and reference them in [`web/src/data/projects.ts`](web/src/data/projects.ts):

```ts
previewImage: 'my-project.png'
```

Images are served through the selected publishing profile (`/me/` on GitHub Pages, `/` on the apex domain).

### Skills

In [`web/src/data/skills.ts`](web/src/data/skills.ts), each object is a skill field with a `field` name and `skills` array. Each skill has a `skill` label and a [`simple-icons`](https://simpleicons.org/) `icon`. The `sawah` theme draws the logos in pixel art; after adding a skill, run its [`art/skills.py`](web/src/themes/sawah/art/skills.py).

## Styling

The `terminal` theme uses the color variables in [`shared/tokens.css`](shared/tokens.css) and the post typography in [`shared/prose.css`](shared/prose.css); its styles live in [`web/src/themes/terminal/styles/globals.css`](web/src/themes/terminal/styles/globals.css). The admin has its own tokens in [`web/src/admin/admin.css`](web/src/admin/admin.css) and its own [design document](web/src/admin/DESIGN.md).
