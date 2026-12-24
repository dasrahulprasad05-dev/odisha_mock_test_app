type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const MAX_CACHE_ENTRIES = 500;
const store = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
let cacheGeneration = 0;

const metrics = {
  hits: 0,
  misses: 0,
  coalesced: 0,
  evictions: 0,
};

function pruneExpired(now: number): void {
  for (const [k, entry] of store.entries()) {
    if (entry.expiresAt <= now) {
      store.delete(k);
    }
  }
}

/**
 * Bounded per-instance LRU TTL cache with concurrent request coalescing (singleflight)
 * so bursts of 200+ students share one DB read instead of stampeding Neon.
 */
export async function getOrSetCached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const cached = store.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    // Refresh insertion order for LRU retention of hot active mock tests
    store.delete(key);
    store.set(key, cached);
    metrics.hits += 1;
    return cached.value;
  }
  if (cached) {
    store.delete(key);
  }

  const running = inFlight.get(key) as Promise<T> | undefined;
  if (running) {
    metrics.coalesced += 1;
    return running;
  }

  metrics.misses += 1;
  const startGeneration = cacheGeneration;
  const promise = loader()
    .then((value) => {
      if (startGeneration === cacheGeneration && value !== null && value !== undefined) {
        const writeNow = Date.now();
        if (store.size >= MAX_CACHE_ENTRIES) {
          pruneExpired(writeNow);
        }
        while (store.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = store.keys().next().value;
          if (!oldestKey) break;
          store.delete(oldestKey);
          metrics.evictions += 1;
        }
        store.set(key, { value, expiresAt: writeNow + ttlMs });
      }
      return value;
    })
    .finally(() => {
      if (inFlight.get(key) === promise) {
        inFlight.delete(key);
      }
    });

  inFlight.set(key, promise);
  return promise;
}

export function getCacheStats() {
  return {
    size: store.size,
    maxEntries: MAX_CACHE_ENTRIES,
    inFlight: inFlight.size,
    ...metrics,
  };
}

export function resetCacheStats(): void {
  metrics.hits = 0;
  metrics.misses = 0;
  metrics.coalesced = 0;
  metrics.evictions = 0;
}

export function invalidateTestCache(prefix?: string): void {
  cacheGeneration += 1;
  if (!prefix) {
    store.clear();
    inFlight.clear();
    return;
  }
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) {
      store.delete(key);
    }
  }
  for (const key of inFlight.keys()) {
    if (key.startsWith(prefix)) {
      inFlight.delete(key);
    }
  }
}
