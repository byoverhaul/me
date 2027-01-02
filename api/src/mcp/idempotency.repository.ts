import { Injectable } from '@nestjs/common'
import { Database } from '../database/database'

export interface IdempotencyRecord {
  key: string
  postId: number
  requestHash: string
  createdAt: string
}

interface IdempotencyRow {
  key: string
  post_id: number
  request_hash: string
  created_at: string
}

/** Stores MCP `create_draft` idempotency keys alongside their created posts. */
@Injectable()
export class IdempotencyRepository {
  constructor(private readonly database: Database) {}

  private get db() {
    return this.database.connection
  }

  find(key: string): IdempotencyRecord | undefined {
    const row = this.db
      .query<IdempotencyRow, { key: string }>(
        `SELECT key, post_id, request_hash, created_at
         FROM mcp_idempotency_keys
         WHERE key = $key`,
      )
      .get({ key })
    return row
      ? {
          key: row.key,
          postId: row.post_id,
          requestHash: row.request_hash,
          createdAt: row.created_at,
        }
      : undefined
  }

  insert(record: IdempotencyRecord) {
    this.db
      .query<
        unknown,
        {
          key: string
          post_id: number
          request_hash: string
          created_at: string
        }
      >(
        `INSERT INTO mcp_idempotency_keys (key, post_id, request_hash, created_at)
         VALUES ($key, $post_id, $request_hash, $created_at)`,
      )
      .run({
        key: record.key,
        post_id: record.postId,
        request_hash: record.requestHash,
        created_at: record.createdAt,
      })
  }
}
