import { createHash, timingSafeEqual } from 'node:crypto'
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common'
import type { Request, Response } from 'express'
import { CmsConfig } from '../admin/cms-config'

/** Machine access to `/mcp`, separate from the owner's browser session. */
@Injectable()
export class McpTokenGuard implements CanActivate {
  constructor(private readonly config: CmsConfig) {}

  canActivate(context: ExecutionContext) {
    const expected = this.config.mcpTokenHashes
    if (expected.length === 0) throw new NotFoundException()

    const http = context.switchToHttp()
    const { authorization = '', origin } = http.getRequest<Request>().headers
    // Agents send no Origin. A foreign one means a web page is calling.
    if (origin !== undefined && origin !== this.config.origin) {
      throw new ForbiddenException()
    }

    const match = /^Bearer ([^\s]+)$/i.exec(authorization)
    if (!match) {
      http.getResponse<Response>().set('WWW-Authenticate', 'Bearer')
      throw new UnauthorizedException()
    }
    const actual = createHash('sha256').update(match[1]).digest()
    let matched = false
    for (const hash of expected) {
      if (timingSafeEqual(actual, hash)) matched = true
    }
    if (!matched) {
      http.getResponse<Response>().set('WWW-Authenticate', 'Bearer')
      throw new UnauthorizedException()
    }
    return true
  }
}
