import {
  Controller,
  Get,
  HttpStatus,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common'
import type { CookieOptions, Request, Response } from 'express'
import {
  ADMIN_BASE_PATH,
  ADMIN_HOME_PATH,
  ADMIN_LOGIN_PATH,
  HEADER_REFERRER_POLICY,
  REFERRER_POLICY_NO_REFERRER,
} from '../common/constants'
import { FLOW_COOKIE, readCookie, SESSION_COOKIE } from './admin-cookies'
import { CmsConfig } from './cms-config'
import { OwnerAuth, type SignInError } from './owner-auth'
import { PublicRoute, type OwnerRequest } from './owner.guard'

function redirect(response: Response, location: string) {
  response.status(HttpStatus.SEE_OTHER).location(location).end()
}

function signInFailed(response: Response, error: SignInError) {
  redirect(response, `${ADMIN_LOGIN_PATH}?error=${error}`)
}

@Controller('admin')
export class AdminController {
  constructor(
    private readonly config: CmsConfig,
    private readonly auth: OwnerAuth,
  ) {}

  private get cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.config.secureCookies,
      sameSite: 'lax',
      path: ADMIN_BASE_PATH,
    }
  }

  @Get('session')
  session(@Req() request: OwnerRequest) {
    return { login: request.owner.login }
  }

  @Get('auth/github')
  @PublicRoute()
  begin(@Req() request: Request, @Res() response: Response) {
    const result = this.auth.beginSignIn(
      readCookie(request.headers.cookie, FLOW_COOKIE),
    )
    if (result.status !== 'started') {
      signInFailed(response, result.status)
      return
    }

    response.cookie(FLOW_COOKIE, result.flowId, {
      ...this.cookieOptions,
      maxAge: result.maxAge,
    })
    redirect(response, result.authorizationUrl)
  }

  @Get('auth/github/callback')
  @PublicRoute()
  async callback(
    @Req() request: Request,
    @Res() response: Response,
    @Query('state') state: unknown,
    @Query('code') code: unknown,
  ) {
    response.set(HEADER_REFERRER_POLICY, REFERRER_POLICY_NO_REFERRER)
    response.clearCookie(FLOW_COOKIE, this.cookieOptions)
    const result = await this.auth.completeSignIn({
      flowId: readCookie(request.headers.cookie, FLOW_COOKIE),
      state,
      code,
      previousSessionId: readCookie(request.headers.cookie, SESSION_COOKIE),
    })
    if (result.status !== 'signed-in') {
      signInFailed(response, result.status)
      return
    }

    response.cookie(SESSION_COOKIE, result.sessionId, {
      ...this.cookieOptions,
      maxAge: result.maxAge,
    })
    redirect(response, ADMIN_HOME_PATH)
  }

  @Post('logout')
  logout(@Req() request: OwnerRequest, @Res() response: Response) {
    this.auth.signOut(readCookie(request.headers.cookie, SESSION_COOKIE))
    response.clearCookie(SESSION_COOKIE, this.cookieOptions)
    response.status(HttpStatus.NO_CONTENT).end()
  }
}
