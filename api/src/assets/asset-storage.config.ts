import {
  CONTROL_OR_SPACE_PATTERN,
  KEBAB_SLUG_PATTERN,
  STORAGE_PREFIX_MAX_LENGTH,
} from '../common/constants'

export interface AssetStorageConfig {
  enabled: boolean
  /** Where the API reaches RustFS/S3 for PUT, HEAD, and DELETE. */
  endpoint: string
  /** Browser-facing origin signed into GET/HEAD presigned URLs. */
  publicEndpoint: string
  region: string
  forcePathStyle: boolean
  accessKeyId: string
  secretAccessKey: string
  bucket: string
  objectPrefix: string
}

export const ASSET_STORAGE_CONFIG = Symbol('ASSET_STORAGE_CONFIG')

const DEFAULT_REGION = 'us-east-1'
const BUCKET_PATTERN = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/
const REGION_PATTERN = /^[a-z0-9-]+$/

const STORAGE_ENV_KEYS = [
  'STORAGE_ENDPOINT',
  'STORAGE_PUBLIC_ENDPOINT',
  'STORAGE_REGION',
  'STORAGE_FORCE_PATH_STYLE',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
  'STORAGE_BUCKET',
  'STORAGE_PREFIX',
] as const

export function isFakeAssetStorageEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.NODE_ENV === 'test' && env.ASSET_STORAGE_FAKE === 'true'
}

export function fakeAssetStorageConfig(): AssetStorageConfig {
  return {
    enabled: true,
    endpoint: 'http://127.0.0.1:9000',
    publicEndpoint: 'https://media.example.test',
    region: DEFAULT_REGION,
    forcePathStyle: true,
    accessKeyId: 'test-access-key',
    secretAccessKey: 'test-secret-key',
    bucket: 'me-dev',
    objectPrefix: 'local',
  }
}

/**
 * Storage is optional: leave every `STORAGE_*` variable unset to run without
 * uploads. Once any storage variable is present, all required fields must be
 * valid so partial misconfiguration fails fast at startup or deploy check.
 */
export function readAssetStorageConfig(
  env: Record<string, string | undefined> = process.env,
): AssetStorageConfig {
  if (isFakeAssetStorageEnabled(env)) {
    return fakeAssetStorageConfig()
  }

  const anySet = STORAGE_ENV_KEYS.some((key) => Boolean(env[key]?.trim()))
  if (!anySet) {
    return {
      enabled: false,
      endpoint: '',
      publicEndpoint: '',
      region: DEFAULT_REGION,
      forcePathStyle: true,
      accessKeyId: '',
      secretAccessKey: '',
      bucket: '',
      objectPrefix: '',
    }
  }

  const endpoint = requireOrigin(env.STORAGE_ENDPOINT, 'STORAGE_ENDPOINT')
  const publicEndpoint = env.STORAGE_PUBLIC_ENDPOINT?.trim()
    ? requireOrigin(env.STORAGE_PUBLIC_ENDPOINT, 'STORAGE_PUBLIC_ENDPOINT')
    : endpoint

  if (
    env.CMS_ORIGIN?.trim().toLowerCase().startsWith('https://') &&
    !publicEndpoint.startsWith('https://')
  ) {
    throw new Error(
      'STORAGE_PUBLIC_ENDPOINT must use HTTPS when CMS_ORIGIN does.',
    )
  }

  const region = env.STORAGE_REGION?.trim() || DEFAULT_REGION
  if (!REGION_PATTERN.test(region)) {
    throw new Error('STORAGE_REGION must be a valid S3 region identifier.')
  }

  const forcePathStyle = parseBoolean(
    env.STORAGE_FORCE_PATH_STYLE,
    'STORAGE_FORCE_PATH_STYLE',
    true,
  )

  const accessKeyId = requireCredential(
    env.STORAGE_ACCESS_KEY_ID,
    'STORAGE_ACCESS_KEY_ID',
  )
  const secretAccessKey = requireCredential(
    env.STORAGE_SECRET_ACCESS_KEY,
    'STORAGE_SECRET_ACCESS_KEY',
  )

  const bucket = requireValue(env.STORAGE_BUCKET, 'STORAGE_BUCKET')
  if (!BUCKET_PATTERN.test(bucket)) {
    throw new Error(
      'STORAGE_BUCKET must be 3 to 63 lowercase letters, numbers, or hyphens.',
    )
  }

  const objectPrefix = env.STORAGE_PREFIX?.trim() ?? ''
  if (
    objectPrefix &&
    (objectPrefix.length > STORAGE_PREFIX_MAX_LENGTH ||
      !KEBAB_SLUG_PATTERN.test(objectPrefix))
  ) {
    throw new Error(
      'STORAGE_PREFIX must use lowercase letters, numbers, and single hyphens.',
    )
  }

  return {
    enabled: true,
    endpoint,
    publicEndpoint,
    region,
    forcePathStyle,
    accessKeyId,
    secretAccessKey,
    bucket,
    objectPrefix,
  }
}

function parseBoolean(
  value: string | undefined,
  name: string,
  defaultValue: boolean,
): boolean {
  const trimmed = value?.trim().toLowerCase()
  if (!trimmed) return defaultValue
  if (trimmed === 'true') return true
  if (trimmed === 'false') return false
  throw new Error(`${name} must be true or false.`)
}

function requireValue(value: string | undefined, name: string): string {
  const trimmed = value?.trim()
  if (!trimmed) {
    throw new Error(`${name} must be set when object storage is configured.`)
  }
  return trimmed
}

function requireCredential(value: string | undefined, name: string): string {
  const trimmed = requireValue(value, name)
  if (CONTROL_OR_SPACE_PATTERN.test(trimmed)) {
    throw new Error(`${name} must not contain whitespace or control characters.`)
  }
  return trimmed
}

/** A path would end up inside the signature and never match the bucket URL. */
function requireOrigin(value: string | undefined, name: string): string {
  const trimmed = requireValue(value, name)
  const url = URL.parse(trimmed)
  if (
    !url ||
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new Error(`${name} must be an HTTP(S) origin without a path.`)
  }
  return url.origin
}
