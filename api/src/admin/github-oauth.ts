import { createHash } from 'node:crypto'
import { Injectable } from '@nestjs/common'
import {
  CONTENT_TYPE_JSON,
  GITHUB_API_ACCEPT,
  GITHUB_API_USER_URL,
  GITHUB_API_VERSION,
  GITHUB_LOGIN_PATTERN,
  GITHUB_OAUTH_AUTHORIZE_URL,
  GITHUB_OAUTH_TOKEN_URL,
  GITHUB_REQUEST_TIMEOUT_MS,
} from '../common/constants'
import { CmsConfig } from './cms-config'

export interface GithubAccount {
  id: number
  login: string
}

@Injectable()
export class GithubOAuth {
  constructor(private readonly config: CmsConfig) {}

  authorize(state: string, verifier: string) {
    const url = new URL(GITHUB_OAUTH_AUTHORIZE_URL)
    url.search = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.callbackUrl,
      scope: '',
      state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      allow_signup: 'false',
    }).toString()
    return url.href
  }

  async identify(code: string, verifier: string): Promise<GithubAccount> {
    const exchange = await fetch(GITHUB_OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: { Accept: CONTENT_TYPE_JSON },
      body: new URLSearchParams({
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        redirect_uri: this.config.callbackUrl,
        code,
        code_verifier: verifier,
      }),
      redirect: 'error',
      signal: AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MS),
    })
    if (!exchange.ok) throw new Error('GitHub token exchange failed.')

    const token: { access_token?: unknown } | null = await exchange.json()
    if (typeof token?.access_token !== 'string' || !token.access_token) {
      throw new Error('GitHub returned no access token.')
    }

    const identity = await fetch(GITHUB_API_USER_URL, {
      headers: {
        Accept: GITHUB_API_ACCEPT,
        Authorization: `Bearer ${token.access_token}`,
        'X-GitHub-Api-Version': GITHUB_API_VERSION,
      },
      redirect: 'error',
      signal: AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MS),
    })
    if (!identity.ok) throw new Error('GitHub account lookup failed.')

    const account: { id?: unknown; login?: unknown } | null =
      await identity.json()
    if (
      typeof account?.id !== 'number' ||
      !Number.isSafeInteger(account.id) ||
      account.id < 1 ||
      typeof account.login !== 'string' ||
      !GITHUB_LOGIN_PATTERN.test(account.login)
    ) {
      throw new Error('GitHub returned an invalid account.')
    }
    return { id: account.id, login: account.login }
  }
}
