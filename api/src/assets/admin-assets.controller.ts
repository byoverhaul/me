import {
  BadRequestException,
  Controller,
  Get,
  PayloadTooLargeException,
  Post,
  Req,
} from '@nestjs/common'
import type { Request } from 'express'
import {
  ASSET_MAX_BYTES,
  ASSET_MIME_TYPES,
  isAssetMimeType,
} from './asset-inspector'
import { AssetsService } from './assets.service'
import { readRequestBytes } from './read-request-bytes'

/** Owner-only blog asset upload and storage status. Protected by `OwnerGuard`. */
@Controller('admin/api/assets')
export class AdminAssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Get('status')
  status() {
    return this.assets.status()
  }

  /** Accepts raw image/SVG bytes with Content-Type matching an allowed MIME type. */
  @Post()
  async upload(@Req() request: Request) {
    const contentType = request.headers['content-type']
      ?.split(';')[0]
      ?.trim()
      .toLowerCase()
    if (!contentType || !isAssetMimeType(contentType)) {
      request.resume()
      throw new BadRequestException(
        `Content-Type must be one of: ${ASSET_MIME_TYPES.join(', ')}.`,
      )
    }

    const maxBytes = ASSET_MAX_BYTES[contentType]
    const bytes = await readRequestBytes(request, maxBytes)
    if (!bytes) {
      throw new PayloadTooLargeException(
        `Asset exceeds the ${Math.round(maxBytes / 1024)} KiB limit for ${contentType}.`,
      )
    }

    return this.assets.upload(bytes, contentType)
  }
}
