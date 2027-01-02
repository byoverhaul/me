import type { Request } from 'express'

/**
 * Streams a raw binary request body up to `maxBytes`. Resolves to `null` as
 * soon as the byte budget is exceeded so oversized uploads never buffer in RAM.
 */
export function readRequestBytes(
  request: Request,
  maxBytes: number,
): Promise<Uint8Array | null> {
  const declared = Number(request.headers['content-length'])
  if (Number.isFinite(declared) && declared > maxBytes) {
    request.resume()
    return Promise.resolve(null)
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = []
    let total = 0
    let done = false

    const finish = (value: Uint8Array | null) => {
      if (done) return
      done = true
      cleanup()
      resolve(value)
    }

    const fail = (error: Error) => {
      if (done) return
      done = true
      cleanup()
      reject(error)
    }

    const onData = (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
      total += buffer.byteLength
      if (total > maxBytes) {
        request.resume()
        finish(null)
        return
      }
      chunks.push(buffer)
    }

    const onEnd = () => finish(Buffer.concat(chunks, total))
    const onError = (error: Error) => fail(error)
    const onAborted = () => fail(new Error('Upload stream was aborted.'))

    const cleanup = () => {
      request.off('data', onData)
      request.off('end', onEnd)
      request.off('error', onError)
      request.off('aborted', onAborted)
    }

    request.on('data', onData)
    request.on('end', onEnd)
    request.on('error', onError)
    request.on('aborted', onAborted)
  })
}
