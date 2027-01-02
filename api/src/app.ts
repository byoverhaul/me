import type { IncomingMessage } from 'node:http'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { RequestHandler } from 'express'
import { MAX_JSON_BODY_BYTES } from './admin/cms-config'
import { AppModule } from './app.module'
import {
  ADMIN_BASE_PATH,
  CACHE_CONTROL_NO_STORE,
  CONTENT_TYPE_JSON,
  HEADER_CACHE_CONTROL,
  HEADER_REFERRER_POLICY,
  HEADER_X_CONTENT_TYPE_OPTIONS,
  HEADER_X_ROBOTS_TAG,
  MCP_ROUTE,
  NOINDEX,
  NOSNIFF,
  REFERRER_POLICY_SAME_ORIGIN,
} from './common/constants'

const MCP_BASE_PATH = `/${MCP_ROUTE}`

const privateHeaders: RequestHandler = (_request, response, next) => {
  response.set({
    [HEADER_CACHE_CONTROL]: CACHE_CONTROL_NO_STORE,
    [HEADER_REFERRER_POLICY]: REFERRER_POLICY_SAME_ORIGIN,
    [HEADER_X_CONTENT_TYPE_OPTIONS]: NOSNIFF,
    [HEADER_X_ROBOTS_TAG]: NOINDEX,
  })
  next()
}

/**
 * `/mcp` parses its own body inside the controller so unauthenticated or
 * disabled requests never pay JSON parsing cost before `McpTokenGuard`.
 */
function isNonMcpJsonRequest(request: IncomingMessage) {
  const pathname = request.url?.split('?', 1)[0] ?? ''
  if (pathname === MCP_BASE_PATH || pathname.startsWith(`${MCP_BASE_PATH}/`)) {
    return false
  }
  const contentType = request.headers['content-type'] ?? ''
  return (
    contentType.split(';', 1)[0].trim().toLowerCase() === CONTENT_TYPE_JSON
  )
}

export async function createApp(logger: false | undefined = undefined) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    abortOnError: false,
    bodyParser: false,
    logger,
  })
  app.disable('x-powered-by')
  // Post bodies carry the full editor document.
  app.useBodyParser('json', {
    limit: MAX_JSON_BODY_BYTES,
    type: isNonMcpJsonRequest,
  })
  app.use(ADMIN_BASE_PATH, privateHeaders)
  app.use(MCP_BASE_PATH, privateHeaders)
  return app
}
