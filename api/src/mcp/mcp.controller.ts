import {
  All,
  Controller,
  HttpStatus,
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
import {
  CACHE_CONTROL_EVENT_STREAM,
  CACHE_CONTROL_NO_STORE,
  CONTENT_TYPE_EVENT_STREAM,
  CONTENT_TYPE_JSON,
  HEADER_CACHE_CONTROL,
  HEADER_CONTENT_TYPE,
  JSON_RPC_INVALID_REQUEST,
  JSON_RPC_PARSE_ERROR,
  MCP_ROUTE,
} from '../common/constants'
import { BlogTools } from './blog-tools'
import { McpTokenGuard } from './mcp-token.guard'

function isJsonContentType(value: string | null) {
  return (
    (value?.split(';', 1)[0].trim().toLowerCase() ?? '') === CONTENT_TYPE_JSON
  )
}

function jsonRpcError(status: number, code: number, message: string) {
  return globalThis.Response.json(
    { jsonrpc: '2.0', error: { code, message }, id: null },
    { status, headers: { [HEADER_CACHE_CONTROL]: CACHE_CONTROL_NO_STORE } },
  )
}

function wrapMcpHandler(handler: McpHttpHandler) {
  return {
    fetch: async (
      request: globalThis.Request,
      options?: Parameters<McpHttpHandler['fetch']>[1],
    ) => {
      let parsedBody = options?.parsedBody
      if (
        request.method.toUpperCase() === 'POST' &&
        parsedBody === undefined &&
        isJsonContentType(request.headers.get(HEADER_CONTENT_TYPE))
      ) {
        const raw = await request.text()
        if (raw.trim().length === 0) {
          return jsonRpcError(
            HttpStatus.BAD_REQUEST,
            JSON_RPC_INVALID_REQUEST,
            'Bad Request: the request body is not a valid JSON-RPC message',
          )
        }
        try {
          parsedBody = JSON.parse(raw)
        } catch {
          return jsonRpcError(
            HttpStatus.BAD_REQUEST,
            JSON_RPC_PARSE_ERROR,
            'Parse error: Invalid JSON',
          )
        }
        if (Array.isArray(parsedBody)) {
          return jsonRpcError(
            HttpStatus.BAD_REQUEST,
            JSON_RPC_INVALID_REQUEST,
            'Invalid Request: JSON-RPC batching is not supported.',
          )
        }
      }
      const response = await handler.fetch(
        request,
        parsedBody === undefined ? options : { ...options, parsedBody },
      )
      const headers = new Headers(response.headers)
      const isEventStream = headers
        .get(HEADER_CONTENT_TYPE)
        ?.toLowerCase()
        .includes(CONTENT_TYPE_EVENT_STREAM)
      headers.set(
        HEADER_CACHE_CONTROL,
        isEventStream ? CACHE_CONTROL_EVENT_STREAM : CACHE_CONTROL_NO_STORE,
      )
      return new globalThis.Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      })
    },
  }
}

@Controller(MCP_ROUTE)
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
    this.handle = toNodeHandler(wrapMcpHandler(this.handler), {
      maxRequestBodySize: MAX_JSON_BODY_BYTES,
      onerror: (error) => this.logger.error(error.message, error.stack),
    })
  }

  /** `PublicRoute` skips the owner session; `McpTokenGuard` takes its place. */
  @All()
  @PublicRoute()
  async serve(@Req() request: Request, @Res() response: Response) {
    await this.handle(request, response)
  }

  async onModuleDestroy() {
    await this.handler.close()
  }
}
