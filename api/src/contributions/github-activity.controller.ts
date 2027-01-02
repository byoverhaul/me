import {
  Controller,
  Get,
  Header,
  ServiceUnavailableException,
} from '@nestjs/common'
import { PublicRoute } from '../admin/owner.guard'
import {
  CACHE_CONTROL_NO_STORE,
  GITHUB_CONTRIBUTIONS_ROUTE,
  HEADER_CACHE_CONTROL,
} from '../common/constants'
import { GitHubActivity } from './github-activity'

@Controller(GITHUB_CONTRIBUTIONS_ROUTE)
export class GitHubActivityController {
  constructor(private readonly activity: GitHubActivity) {}

  @Get()
  @PublicRoute()
  @Header(HEADER_CACHE_CONTROL, CACHE_CONTROL_NO_STORE)
  async get() {
    const snapshot = await this.activity.get()
    if (!snapshot)
      throw new ServiceUnavailableException(
        'GitHub contribution activity is unavailable.',
      )
    return snapshot
  }
}
