import { Injectable } from '@nestjs/common'
import {
  ADMIN_AUTH_CALLBACK_PATH,
  CONTROL_OR_SPACE_PATTERN,
} from '../common/constants'

function required(name: string) {
  const value = process.env[name]?.trim()
  if (!value) throw new Error(`Set ${name} before starting the CMS.`)
  return value
}

function readCredential(name: string) {
  const value = required(name)
  if (CONTROL_OR_SPACE_PATTERN.test(value)) {
    throw new Error(`${name} must be a single GitHub OAuth credential.`)
  }
  return value
}

function readOrigin() {
  const value = required('CMS_ORIGIN')
  const origin = URL.parse(value)
  if (origin?.origin === value && origin.protocol === 'https:') return origin
  if (
    origin?.origin === value &&
    origin.protocol === 'http:' &&
    origin.hostname === '127.0.0.1' &&
    process.env.NODE_ENV !== 'production'
  ) {
    return origin
  }
  throw new Error(
    'CMS_ORIGIN must be an HTTPS origin or a local loopback HTTP origin in development.',
  )
}

function readOwnerId() {
  const value = required('CMS_GITHUB_OWNER_ID')
  const id = Number(value)
  if (!/^[1-9][0-9]*$/.test(value) || !Number.isSafeInteger(id)) {
    throw new Error('CMS_GITHUB_OWNER_ID must be a positive GitHub account ID.')
  }
  return id
}

export const MAX_JSON_BODY_BYTES = 1024 * 1024

const MAX_MCP_TOKEN_HASHES = 4
const EMPTY_TOKEN_SHA256 =
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

/**
 * Comma-separated SHA-256 hashes of accepted agent tokens.
 * Without any, `/mcp` is disabled; list two during zero-downtime rotation.
 */
function readMcpTokenHashes(): readonly Buffer[] {
  const value = process.env.CMS_MCP_TOKEN_SHA256?.trim()
  if (!value) return []
  const entries = value.split(',').map((part) => part.trim())
  if (entries.length > MAX_MCP_TOKEN_HASHES) {
    throw new Error(
      `CMS_MCP_TOKEN_SHA256 accepts at most ${MAX_MCP_TOKEN_HASHES} comma-separated hashes.`,
    )
  }
  return entries.map((entry) => {
    if (!/^[0-9a-f]{64}$/i.test(entry)) {
      throw new Error(
        'CMS_MCP_TOKEN_SHA256 must contain comma-separated SHA-256 hashes in hex.',
      )
    }
    if (entry.toLowerCase() === EMPTY_TOKEN_SHA256) {
      throw new Error(
        'CMS_MCP_TOKEN_SHA256 must not be the hash of an empty token.',
      )
    }
    return Buffer.from(entry, 'hex')
  })
}

@Injectable()
export class CmsConfig {
  private readonly url = readOrigin()
  readonly origin = this.url.origin
  readonly secureCookies = this.url.protocol === 'https:'
  readonly callbackUrl = new URL(ADMIN_AUTH_CALLBACK_PATH, this.url).href
  readonly clientId = readCredential('CMS_GITHUB_CLIENT_ID')
  readonly clientSecret = readCredential('CMS_GITHUB_CLIENT_SECRET')
  readonly ownerId = readOwnerId()
  readonly mcpTokenHashes = readMcpTokenHashes()
}
