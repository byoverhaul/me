import { Controller, Get, Header } from '@nestjs/common'
import { PublicRoute } from './admin/owner.guard'
import {
  CACHE_CONTROL_NO_STORE,
  HEADER_CACHE_CONTROL,
  HEALTH_ROUTE,
} from './common/constants'

@Controller()
export class HealthController {
  @Get(HEALTH_ROUTE)
  @PublicRoute()
  @Header(HEADER_CACHE_CONTROL, CACHE_CONTROL_NO_STORE)
  health() {
    return { status: 'ok' }
  }
}
