interface CacheEntry<T> {
  value: T
  expiresAt: number
}

interface InflightEntry<T> {
  promise: Promise<T>
  cancelled: boolean
}

/** Bounded in-memory TTL cache for short-lived presigned storage URLs. */
export class TtlCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>()
  private readonly inflight = new Map<string, InflightEntry<T>>()

  constructor(private readonly maxEntries: number) {}

  async getOrLoad(
    key: string,
    loader: () => Promise<{ value: T; ttlMs: number }>,
    now = Date.now(),
  ): Promise<T> {
    const existing = this.entries.get(key)
    if (existing && existing.expiresAt > now) {
      // Refresh LRU insertion order.
      this.entries.delete(key)
      this.entries.set(key, existing)
      return existing.value
    }
    if (existing) this.entries.delete(key)

    const pending = this.inflight.get(key)
    if (pending) return pending.promise

    const entry: InflightEntry<T> = {
      promise: undefined as unknown as Promise<T>,
      cancelled: false,
    }
    entry.promise = loader()
      .then(({ value, ttlMs }) => {
        if (!entry.cancelled) {
          this.set(key, value, ttlMs, now)
        }
        return value
      })
      .finally(() => {
        if (this.inflight.get(key) === entry) {
          this.inflight.delete(key)
        }
      })
    this.inflight.set(key, entry)
    return entry.promise
  }

  delete(key: string): void {
    this.entries.delete(key)
    const pending = this.inflight.get(key)
    if (pending) {
      pending.cancelled = true
      this.inflight.delete(key)
    }
  }

  clear(): void {
    this.entries.clear()
    for (const pending of this.inflight.values()) {
      pending.cancelled = true
    }
    this.inflight.clear()
  }

  private set(key: string, value: T, ttlMs: number, now: number): void {
    this.entries.delete(key)
    while (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value
      if (oldest === undefined) break
      this.entries.delete(oldest)
    }
    this.entries.set(key, { value, expiresAt: now + ttlMs })
  }
}
