export class LruCache<V> {
  private map = new Map<string, { value: V; expires: number }>();
  constructor(private readonly max = 500, private readonly ttlMs = 24 * 60 * 60 * 1000) {}

  get(key: string, now = Date.now()): V | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    if (hit.expires < now) {
      this.map.delete(key);
      return undefined;
    }
    // refresh recency
    this.map.delete(key);
    this.map.set(key, hit);
    return hit.value;
  }

  /** `ttlMs` overrides the cache-wide default for this entry. */
  set(key: string, value: V, now = Date.now(), ttlMs = this.ttlMs): void {
    if (this.map.has(key)) this.map.delete(key);
    this.map.set(key, { value, expires: now + ttlMs });
    while (this.map.size > this.max) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  get size(): number {
    return this.map.size;
  }
}
