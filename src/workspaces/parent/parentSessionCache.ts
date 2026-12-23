export const PARENT_CACHE_FRESHNESS = {
  childrenMs: 30_000,
  feedMs: 5 * 60_000,
  articleMs: 10 * 60_000,
  goldVisaMs: 5 * 60_000,
  libraryMs: 10 * 60_000,
  mealMs: 10 * 60_000,
} as const;

type ValueEntry = { value: unknown; expiresAt: number };
type PendingEntry = { promise: Promise<unknown>; controller: AbortController };

/** In-memory cache for one authenticated Parent App session only. */
export class ParentSessionCache {
  private readonly values = new Map<string, ValueEntry>();
  private readonly pending = new Map<string, PendingEntry>();
  private readonly keyVersions = new Map<string, number>();
  private generation = 0;

  constructor(readonly parentSubject: string) {}

  key(childId: string | null, endpoint: string, params = ''): string {
    return `${this.parentSubject}|${childId ?? '-'}|${endpoint}|${params}`;
  }

  get<T>(key: string, now = Date.now()): T | undefined {
    const entry = this.values.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= now) {
      this.values.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  getOrLoad<T>(key: string, freshnessMs: number, load: (signal: AbortSignal) => Promise<T>): Promise<T> {
    const cached = this.get<T>(key);
    if (cached !== undefined) return Promise.resolve(cached);

    const existing = this.pending.get(key);
    if (existing) return existing.promise as Promise<T>;

    const controller = new AbortController();
    const generation = this.generation;
    const version = this.keyVersions.get(key) ?? 0;
    let promise: Promise<T>;
    promise = load(controller.signal).then((value) => {
      if (generation === this.generation && version === (this.keyVersions.get(key) ?? 0) && !controller.signal.aborted) {
        this.values.set(key, { value, expiresAt: Date.now() + freshnessMs });
      }
      return value;
    }).finally(() => {
      if (this.pending.get(key)?.promise === promise) this.pending.delete(key);
    });
    this.pending.set(key, { promise, controller });
    return promise;
  }

  invalidate(key: string): void {
    this.values.delete(key);
    this.keyVersions.set(key, (this.keyVersions.get(key) ?? 0) + 1);
  }

  invalidateChild(childId: string): void {
    const prefix = `${this.parentSubject}|${childId}|`;
    for (const key of new Set([...this.values.keys(), ...this.pending.keys()])) {
      if (!key.startsWith(prefix)) continue;
      this.invalidate(key);
      this.pending.get(key)?.controller.abort();
      this.pending.delete(key);
    }
  }

  clear(): void {
    this.generation++;
    for (const entry of this.pending.values()) entry.controller.abort();
    this.pending.clear();
    this.values.clear();
    this.keyVersions.clear();
  }
}
