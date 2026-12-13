type CacheEntry<T> = {
  value: T;
  expiresAt: number;
};

const MAX_CACHE_ENTRIES = 250;
const store = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
let cacheGeneration = 0;

/**
 * Bounded per-instance TTL cache with concurrent request coalescing (singleflight)
 * so bursts of 200 students share one DB read instead of stampeding Neon.
 */
export async function getOrSetCached<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const cached = store.get(key) as CacheEntry<T> | undefined;
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const running = inFlight.get(key) as Promise<T> | undefined;
  if (running) {
    return running;
  }

  const startGeneration = cacheGeneration;
  const promise = loader()
    .then((value) => {
      if (startGeneration === cacheGeneration && value !== null && value !== undefined) {
        if (store.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = store.keys().next().value;
          if (oldestKey) store.delete(oldestKey);
        }
        store.set(key, { value, expiresAt: Date.now() + ttlMs });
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
