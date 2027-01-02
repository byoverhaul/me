import 'reflect-metadata'
import { createApp } from './app'
import { DEFAULT_API_HOST, parseListenPort } from './common/constants'

async function bootstrap() {
  const port = parseListenPort(process.env.PORT)
  const host = process.env.HOST?.trim() || DEFAULT_API_HOST
  const app = await createApp()
  app.enableShutdownHooks()
  await app.listen(port, host)
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'CMS failed to start.')
  process.exitCode = 1
})
