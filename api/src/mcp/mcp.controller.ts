import {
  All,
  Controller,
  Logger,
  Req,
  Res,
  UseGuards,
  type OnModuleDestroy,
} from '@nestjs/common'
import { toNodeHandler } from '@modelcontextprotocol/node'
import {
  createMcpHandler,
  type McpHttpHandler,
} from '@modelcontextprotocol/server'
import type { Request, Response } from 'express'
import { MAX_JSON_BODY_BYTES } from '../admin/cms-config'
import { PublicRoute } from '../admin/owner.guard'
import { BlogTools } from './blog-tools'
import { McpTokenGuard } from './mcp-token.guard'

function withNoStoreCacheControl(handler: McpHttpHandler) {
  return {
    fetch: async (
      request: globalThis.Request,
      options?: Parameters<McpHttpHandler['fetch']>[1],
    ) => {
      const response = await handler.fetch(request, options)
      const headers = new Headers(response.headers)
      const isEventStream = headers
        .get('content-type')
        ?.toLowerCase()
        .includes('text/event-stream')
      headers.set(
        'cache-control',
        isEventStream ? 'no-store, no-transform' : 'no-store',
      )
      return new globalThis.Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      })
    },
  }
}

@Controller('mcp')
@UseGuards(McpTokenGuard)
export class McpController implements OnModuleDestroy {
  private readonly logger = new Logger(McpController.name)
  private readonly handler: McpHttpHandler
  private readonly handle

  constructor(tools: BlogTools) {
    this.handler = createMcpHandler(() => tools.createServer(), {
      maxRequestBodySize: MAX_JSON_BODY_BYTES,
      onerror: (error) => this.logger.warn(error.message),
    })
    this.handle = toNodeHandler(withNoStoreCacheControl(this.handler), {
      maxRequestBodySize: MAX_JSON_BODY_BYTES,
      onerror: (error) => this.logger.error(error.message, error.stack),
    })
  }

  /** `PublicRoute` skips the owner session; `McpTokenGuard` takes its place. */
  @All()
  @PublicRoute()
  async serve(@Req() request: Request, @Res() response: Response) {
    await this.handle(request, response, request.body)
  }

  async onModuleDestroy() {
    await this.handler.close()
  }
}
