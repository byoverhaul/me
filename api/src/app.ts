import type { IncomingMessage } from 'node:http'
import { NestFactory } from '@nestjs/core'
import type { NestExpressApplication } from '@nestjs/platform-express'
import type { RequestHandler } from 'express'
import { MAX_JSON_BODY_BYTES } from './admin/cms-config'
import { AppModule } from './app.module'

const privateHeaders: RequestHandler = (_request, response, next) => {
  response.set({
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
    'X-Robots-Tag': 'noindex',
  })
  next()
}

/**
 * `/mcp` parses its own body inside the controller so unauthenticated or
 * disabled requests never pay JSON parsing cost before `McpTokenGuard`.
 */
function isNonMcpJsonRequest(request: IncomingMessage) {
  const pathname = request.url?.split('?', 1)[0] ?? ''
  if (pathname === '/mcp' || pathname.startsWith('/mcp/')) return false
  const contentType = request.headers['content-type'] ?? ''
  return (
    contentType.split(';', 1)[0].trim().toLowerCase() === 'application/json'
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
  app.use('/admin', privateHeaders)
  app.use('/mcp', privateHeaders)
  return app
}
