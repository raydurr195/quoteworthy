import { LruCache } from '../src/cache/lru';

describe('LruCache', () => {
  it('evicts least recently used and expires by ttl', () => {
    const c = new LruCache<number>(2, 1000);
    c.set('a', 1, 0);
    c.set('b', 2, 0);
    expect(c.get('a', 1)).toBe(1); // a is now most recent
    c.set('c', 3, 1);
    expect(c.get('b', 2)).toBeUndefined();
    expect(c.get('a', 2)).toBe(1);
    expect(c.get('a', 2000)).toBeUndefined();
  });

  it('lets an entry override the default ttl', () => {
    const c = new LruCache<string>(10, 1000);
    c.set('long', 'x', 0);
    c.set('short', 'y', 0, 100);
    expect(c.get('short', 101)).toBeUndefined();
    expect(c.get('long', 101)).toBe('x');
  });
});
