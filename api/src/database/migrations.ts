/**
 * Ordered schema migrations. Each entry runs once, in a transaction, and its
 * position (1-based) becomes the database's `user_version`. Append only.
 */
export const MIGRATIONS: readonly string[] = [
  `CREATE TABLE posts (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    excerpt TEXT NOT NULL DEFAULT '',
    content_json TEXT NOT NULL,
    content_html TEXT NOT NULL,
    word_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'draft'
      CHECK (status IN ('draft', 'scheduled', 'published', 'archived')),
    published_at TEXT,
    first_published_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    CHECK (status NOT IN ('scheduled', 'published') OR published_at IS NOT NULL)
  );
  CREATE INDEX posts_status_published_at ON posts (status, published_at);`,
  `CREATE TABLE settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );`,
  `CREATE TABLE assets (
    id TEXT PRIMARY KEY,
    object_key TEXT NOT NULL UNIQUE,
    mime_type TEXT NOT NULL
      CHECK (mime_type IN ('image/svg+xml', 'image/webp', 'image/png', 'image/jpeg')),
    byte_size INTEGER NOT NULL CHECK (byte_size > 0),
    width INTEGER NOT NULL CHECK (width > 0),
    height INTEGER NOT NULL CHECK (height > 0),
    created_at TEXT NOT NULL,
    expires_at TEXT
  );
  CREATE INDEX assets_expires_at ON assets (expires_at) WHERE expires_at IS NOT NULL;

  CREATE TABLE post_assets (
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
    role TEXT NOT NULL CHECK (role IN ('inline', 'cover', 'og')),
    PRIMARY KEY (post_id, asset_id, role)
  );
  CREATE INDEX post_assets_asset_id ON post_assets (asset_id);

  ALTER TABLE posts ADD COLUMN cover_asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL;
  ALTER TABLE posts ADD COLUMN cover_alt TEXT NOT NULL DEFAULT '';
  ALTER TABLE posts ADD COLUMN og_asset_id TEXT REFERENCES assets(id) ON DELETE SET NULL;`,
  `ALTER TABLE assets ADD COLUMN state TEXT NOT NULL DEFAULT 'ready'
    CHECK (state IN ('uploading', 'ready', 'deleting'));
  CREATE INDEX assets_state_expires_at ON assets (state, expires_at)
    WHERE expires_at IS NOT NULL;`,
  `CREATE TABLE mcp_idempotency_keys (
    key TEXT PRIMARY KEY,
    post_id INTEGER NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
    request_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX mcp_idempotency_keys_post_id ON mcp_idempotency_keys (post_id);`,
]
