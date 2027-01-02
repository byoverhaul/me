import { Module } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { AdminController } from './admin/admin.controller'
import { CmsConfig } from './admin/cms-config'
import { GithubOAuth } from './admin/github-oauth'
import { OwnerAuth } from './admin/owner-auth'
import { OwnerGuard } from './admin/owner.guard'
import { Sessions } from './admin/sessions'
import { AdminAssetsController } from './assets/admin-assets.controller'
import {
  ASSET_STORAGE_CONFIG,
  type AssetStorageConfig,
  isFakeAssetStorageEnabled,
  readAssetStorageConfig,
} from './assets/asset-storage.config'
import { AssetsRepository } from './assets/assets.repository'
import { AssetsService } from './assets/assets.service'
import { MemoryObjectStorage } from './assets/memory-object-storage'
import { OBJECT_STORAGE } from './assets/object-storage'
import { PublicAssetsController } from './assets/public-assets.controller'
import { S3ObjectStorage } from './assets/s3-object-storage'
import { Database } from './database/database'
import { GitHubActivity } from './contributions/github-activity'
import { GitHubActivityController } from './contributions/github-activity.controller'
import { HealthController } from './health.controller'
import { BlogTools } from './mcp/blog-tools'
import { IdempotencyRepository } from './mcp/idempotency.repository'
import { McpController } from './mcp/mcp.controller'
import { AdminPostsController } from './posts/admin-posts.controller'
import { PublicPostsController } from './posts/public-posts.controller'
import { PostsRepository } from './posts/posts.repository'
import { PostsService } from './posts/posts.service'
import { SiteThemeController } from './site-theme/site-theme.controller'
import { SiteThemeRepository } from './site-theme/site-theme.repository'

@Module({
  controllers: [
    HealthController,
    AdminController,
    AdminAssetsController,
    PublicAssetsController,
    GitHubActivityController,
    AdminPostsController,
    PublicPostsController,
    SiteThemeController,
    McpController,
  ],
  providers: [
    CmsConfig,
    GithubOAuth,
    Sessions,
    OwnerAuth,
    GitHubActivity,
    Database,
    {
      provide: ASSET_STORAGE_CONFIG,
      useFactory: () => readAssetStorageConfig(),
    },
    {
      provide: OBJECT_STORAGE,
      inject: [ASSET_STORAGE_CONFIG],
      useFactory: (config: AssetStorageConfig) => {
        if (!config.enabled) return null
        if (isFakeAssetStorageEnabled()) {
          return new MemoryObjectStorage(config.publicEndpoint, config.bucket)
        }
        return new S3ObjectStorage(config)
      },
    },
    AssetsRepository,
    AssetsService,
    PostsRepository,
    PostsService,
    SiteThemeRepository,
    IdempotencyRepository,
    BlogTools,
    { provide: APP_GUARD, useClass: OwnerGuard },
  ],
})
export class AppModule {}
