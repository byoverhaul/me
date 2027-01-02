import { All, Controller, Req, Res, UseGuards } from '@nestjs/common'
import { toNodeHandler } from '@modelcontextprotocol/node'
import { createMcpHandler } from '@modelcontextprotocol/server'
import type { Request, Response } from 'express'
import { PublicRoute } from '../admin/owner.guard'
import { BlogTools } from './blog-tools'
import { McpTokenGuard } from './mcp-token.guard'

@Controller('mcp')
@UseGuards(McpTokenGuard)
export class McpController {
  private readonly handle

  constructor(tools: BlogTools) {
    this.handle = toNodeHandler(createMcpHandler(() => tools.createServer()))
  }

  /** `PublicRoute` skips the owner session; `McpTokenGuard` takes its place. */
  @All()
  @PublicRoute()
  async serve(@Req() request: Request, @Res() response: Response) {
    response.set('Cache-Control', 'no-store')
    await this.handle(request, response, request.body)
  }
}
