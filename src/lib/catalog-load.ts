/** Bounded, single-flight catalogue reader for crawler bursts. Only successful
 * results are cached; a failed refresh can serve the last successful view. */
export function createCatalogLoader<T>(load: (key: string) => Promise<T>, options = { concurrency: 8, ttl: 30_000, stale: 600_000, maxKeys: 512 }) {
  const cached = new Map<string, { value: T; time: number }>();
  const pending = new Map<string, Promise<T>>();
  let active = 0;
  const waiting: (() => void)[] = [];
  async function acquire() {
    if (active < options.concurrency) { active++; return; }
    if (waiting.length >= options.maxKeys) throw new Error("catalog_busy");
    await new Promise<void>(resolve => waiting.push(resolve));
  }
  function release() {
    const next = waiting.shift();
    if (next) next(); else active--;
  }
  function get(key: string): Promise<T> {
    const old = cached.get(key);
    if (old && Date.now() - old.time < options.ttl) return Promise.resolve(old.value);
    const existing = pending.get(key);
    if (existing) return existing;
    const promise = (async () => {
      try {
        await acquire();
        let result: T;
        try {
          try { result = await load(key); }
          catch { await new Promise(resolve => setTimeout(resolve, 120)); result = await load(key); }
        } finally { release(); }
        cached.delete(key);
        if (cached.size >= options.maxKeys) cached.delete(cached.keys().next().value!);
        cached.set(key, { value: result, time: Date.now() });
        return result;
      } catch (error) {
        if (old && Date.now() - old.time < options.stale) return old.value;
        throw error;
      }
    })().finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  }
  return get;
}
