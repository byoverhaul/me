import type { Request } from 'express'

export const DEFAULT_UPLOAD_TIMEOUT_MS = 30_000

export class RequestBodyTimeoutError extends Error {
  constructor(message = 'Upload timed out before the request body finished.') {
    super(message)
    this.name = 'RequestBodyTimeoutError'
  }
}

export class RequestBodyAbortedError extends Error {
  constructor(message = 'Upload stream was aborted.') {
    super(message)
    this.name = 'RequestBodyAbortedError'
  }
}

/**
 * Streams a raw binary request body up to `maxBytes` with a bounded read
 * timeout. Resolves to `null` as soon as the byte budget is exceeded so
 * oversized uploads never buffer in RAM.
 */
export function readRequestBytes(
  request: Request,
  maxBytes: number,
  timeoutMs = DEFAULT_UPLOAD_TIMEOUT_MS,
): Promise<Uint8Array | null> {
  const declaredRaw = request.headers['content-length']
  const declared =
    declaredRaw !== undefined && /^\d+$/.test(String(declaredRaw).trim())
      ? Number(declaredRaw)
      : Number.NaN

  if (Number.isFinite(declared) && declared > maxBytes) {
    request.resume()
    return Promise.resolve(null)
  }
  if (request.destroyed && !request.complete) {
    return Promise.reject(new RequestBodyAbortedError())
  }
  if (request.complete || request.readableEnded) {
    return Promise.resolve(new Uint8Array(0))
  }

  return new Promise((resolve, reject) => {
    let preallocated: Buffer | null =
      Number.isInteger(declared) && declared > 0 && declared <= maxBytes
        ? Buffer.allocUnsafe(declared)
        : null
    let chunks: Buffer[] = []
    let total = 0
    let done = false

    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            request.resume()
            fail(new RequestBodyTimeoutError())
          }, timeoutMs)
        : undefined
    timer?.unref()

    const cleanup = () => {
      if (timer) clearTimeout(timer)
      request.off('data', onData)
      request.off('end', onEnd)
      request.off('error', onError)
      request.off('aborted', onAborted)
      request.off('close', onClose)
    }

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
      const nextTotal = total + buffer.byteLength
      if (nextTotal > maxBytes) {
        preallocated = null
        chunks = []
        request.resume()
        finish(null)
        return
      }
      if (preallocated) {
        if (nextTotal <= preallocated.byteLength) {
          buffer.copy(preallocated, total)
          total = nextTotal
          return
        }
        // Stream exceeded its declared Content-Length (still within maxBytes).
        chunks = [Buffer.from(preallocated.subarray(0, total)), buffer]
        preallocated = null
        total = nextTotal
        return
      }
      chunks.push(buffer)
      total = nextTotal
    }

    const onEnd = () => {
      if (preallocated) {
        finish(preallocated.subarray(0, total))
        return
      }
      finish(Buffer.concat(chunks, total))
    }
    const onError = (error: Error) => fail(error)
    const onAborted = () => fail(new RequestBodyAbortedError())
    const onClose = () => {
      if (!request.complete && !request.readableEnded) {
        fail(new RequestBodyAbortedError())
      }
    }

    request.on('data', onData)
    request.on('end', onEnd)
    request.on('error', onError)
    request.on('aborted', onAborted)
    request.on('close', onClose)
  })
}
