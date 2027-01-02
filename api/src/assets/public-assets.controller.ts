import {
  Controller,
  Get,
  Head,
  HttpStatus,
  Param,
  Res,
} from '@nestjs/common'
import type { Response } from 'express'
import { PublicRoute } from '../admin/owner.guard'
import {
  HEADER_CACHE_CONTROL,
  HEADER_X_CONTENT_TYPE_OPTIONS,
  NOSNIFF,
  PUBLIC_ASSETS_ROUTE,
} from '../common/constants'
import {
  ASSET_HEAD_REDIRECT_CACHE_CONTROL,
  ASSET_REDIRECT_CACHE_CONTROL,
  AssetsService,
} from './assets.service'

/**
 * Public stable URLs for uploaded blog assets. Verifies the asset exists in
 * SQLite and redirects to a short-lived signed RustFS URL on the media origin.
 */
@Controller(PUBLIC_ASSETS_ROUTE)
export class PublicAssetsController {
  constructor(private readonly assets: AssetsService) {}

  // Declare @Head before @Get: Express matches HEAD against an earlier GET route.
  @Head(':id/content')
  @PublicRoute()
  head(@Param('id') id: string, @Res() response: Response) {
    return this.redirect(id, response, 'head')
  }

  @Get(':id/content')
  @PublicRoute()
  content(@Param('id') id: string, @Res() response: Response) {
    return this.redirect(id, response, 'get')
  }

  private async redirect(
    id: string,
    response: Response,
    method: 'get' | 'head',
  ) {
    const url = await this.assets.contentUrl(id, method)
    // HEAD redirects sign a HEAD-only SigV4 URL; mark no-store so shared caches
    // cannot overwrite a cached GET redirect's Location header (RFC 9111 §4.3.5).
    response.setHeader(
      HEADER_CACHE_CONTROL,
      method === 'head'
        ? ASSET_HEAD_REDIRECT_CACHE_CONTROL
        : ASSET_REDIRECT_CACHE_CONTROL,
    )
    response.setHeader(HEADER_X_CONTENT_TYPE_OPTIONS, NOSNIFF)
    return response.redirect(HttpStatus.FOUND, url)
  }
}
