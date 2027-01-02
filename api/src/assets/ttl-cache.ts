interface CacheEntry<T> {
  value: T
  expiresAt: number
}

/** Bounded in-memory TTL cache for short-lived presigned storage URLs. */
export class TtlCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>()
  private readonly inflight = new Map<string, Promise<T>>()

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
    if (pending) return pending

    const task = loader()
      .then(({ value, ttlMs }) => {
        this.set(key, value, ttlMs, now)
        return value
      })
      .finally(() => {
        this.inflight.delete(key)
      })
    this.inflight.set(key, task)
    return task
  }

  delete(key: string): void {
    this.entries.delete(key)
  }

  clear(): void {
    this.entries.clear()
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
