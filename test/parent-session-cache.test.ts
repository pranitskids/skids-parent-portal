import { describe, expect, it } from 'bun:test';
import { ParentSessionCache } from '../src/workspaces/parent/parentSessionCache';

describe('ParentSessionCache', () => {
  it('deduplicates concurrent loads and reuses successful values', async () => {
    const cache = new ParentSessionCache('parent-a');
    let calls = 0;
    const load = () => cache.getOrLoad(cache.key('child-a', 'feed'), 60_000, async () => {
      calls++;
      await Promise.resolve();
      return { today: null };
    });

    const [first, second] = await Promise.all([load(), load()]);
    expect(first).toBe(second);
    expect(calls).toBe(1);
    expect(await load()).toBe(first);
    expect(calls).toBe(1);
  });

  it('does not cache failures and permits retry', async () => {
    const cache = new ParentSessionCache('parent-a');
    let calls = 0;
    const load = () => cache.getOrLoad(cache.key('child-a', 'article', 'one'), 60_000, async () => {
      calls++;
      if (calls === 1) throw new Error('temporary');
      return { title: 'retry succeeded' };
    });

    await expect(load()).rejects.toThrow('temporary');
    await expect(load()).resolves.toEqual({ title: 'retry succeeded' });
    expect(calls).toBe(2);
  });

  it('invalidates child values and aborts pending work on clear', async () => {
    const cache = new ParentSessionCache('parent-a');
    const childKey = cache.key('child-a', 'feed');
    const otherChildKey = cache.key('child-b', 'feed');
    await cache.getOrLoad(childKey, 60_000, async () => 'child-a');
    await cache.getOrLoad(otherChildKey, 60_000, async () => 'child-b');

    cache.invalidateChild('child-a');
    expect(cache.get<string>(childKey)).toBeUndefined();
    expect(cache.get<string>(otherChildKey)).toBe('child-b');

    let aborted = false;
    const pending = cache.getOrLoad(cache.key('child-b', 'article', 'one'), 60_000, (signal) => new Promise<string>((_, reject) => {
      signal.addEventListener('abort', () => { aborted = true; reject(new DOMException('aborted', 'AbortError')); }, { once: true });
    }));
    cache.clear();
    await expect(pending).rejects.toHaveProperty('name', 'AbortError');
    expect(aborted).toBe(true);
    expect(cache.get<string>(otherChildKey)).toBeUndefined();
  });
});
