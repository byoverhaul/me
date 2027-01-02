import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  PayloadTooLargeException,
  Post,
  Req,
  RequestTimeoutException,
  ServiceUnavailableException,
} from '@nestjs/common'
import type { Request } from 'express'
import {
  ASSET_MAX_BYTES,
  ASSET_MIME_TYPES,
  isAssetMimeType,
} from './asset-inspector'
import { AssetsService } from './assets.service'
import {
  readRequestBytes,
  RequestBodyAbortedError,
  RequestBodyTimeoutError,
} from './read-request-bytes'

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
    if (!this.assets.status().enabled) {
      request.resume()
      throw new ServiceUnavailableException(
        'Asset storage is not configured on this server.',
      )
    }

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
    let bytes: Uint8Array | null
    try {
      bytes = await readRequestBytes(request, maxBytes)
    } catch (error) {
      if (error instanceof RequestBodyTimeoutError) {
        throw new RequestTimeoutException(error.message)
      }
      if (error instanceof RequestBodyAbortedError) {
        throw new BadRequestException(error.message)
      }
      throw error
    }
    if (!bytes) {
      throw new PayloadTooLargeException(
        `Asset exceeds the ${Math.round(maxBytes / 1024)} KiB limit for ${contentType}.`,
      )
    }

    return this.assets.upload(bytes, contentType)
  }

  /** Immediately deletes an unreferenced asset discarded in the editor. */
  @Delete(':id')
  @HttpCode(204)
  delete(@Param('id') id: string) {
    return this.assets.deleteUnreferenced(id)
  }
}
