import { MAX_RECENT, parseRecent, pushRecent } from '../src/lib/recent';
import { makeProduct } from './helpers';

describe('parseRecent', () => {
  it('returns an empty list for missing or corrupt storage', () => {
    expect(parseRecent(null)).toEqual([]);
    expect(parseRecent('')).toEqual([]);
    expect(parseRecent('{not json')).toEqual([]);
    expect(parseRecent('{"items":[]}')).toEqual([]);
  });

  it('keeps valid products in order and drops invalid or duplicate entries', () => {
    const rice = makeProduct({ id: 'p1', name: 'Rice' });
    const tea = makeProduct({ id: 'p2', name: 'Tea' });
    const raw = JSON.stringify([rice, { id: 'broken' }, tea, rice, null]);
    expect(parseRecent(raw).map((p) => p.id)).toEqual(['p1', 'p2']);
  });

  it('caps the list at the maximum', () => {
    const raw = JSON.stringify(Array.from({ length: 20 }, (_, i) => makeProduct({ id: `p${i}` })));
    expect(parseRecent(raw)).toHaveLength(MAX_RECENT);
  });
});

describe('pushRecent', () => {
  const rice = makeProduct({ id: 'p1', name: 'Rice' });
  const tea = makeProduct({ id: 'p2', name: 'Tea' });
  const oil = makeProduct({ id: 'p3', name: 'Oil' });

  it('puts the newest product first', () => {
    expect(pushRecent([rice, tea], oil).map((p) => p.id)).toEqual(['p3', 'p1', 'p2']);
  });

  it('moves an existing product to the front instead of duplicating it', () => {
    expect(pushRecent([rice, tea], tea).map((p) => p.id)).toEqual(['p2', 'p1']);
  });

  it('caps the list', () => {
    const items = [rice, tea, oil];
    expect(pushRecent(items, makeProduct({ id: 'p4' }), 2).map((p) => p.id)).toEqual(['p4', 'p1']);
  });

  it('does not mutate the input list', () => {
    const items = [rice];
    pushRecent(items, tea);
    expect(items).toEqual([rice]);
  });
});
