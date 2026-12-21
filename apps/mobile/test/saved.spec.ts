import { isSaved, parseSaved, toggleSaved } from '../src/lib/saved';
import { makeProduct } from './helpers';

describe('parseSaved', () => {
  it('returns an empty list for missing or corrupt storage', () => {
    expect(parseSaved(null)).toEqual([]);
    expect(parseSaved('')).toEqual([]);
    expect(parseSaved('{not json')).toEqual([]);
    expect(parseSaved('{"items":[]}')).toEqual([]);
  });

  it('keeps valid products in order and drops invalid or duplicate entries', () => {
    const rice = makeProduct({ id: 'p1', name: 'Rice' });
    const tea = makeProduct({ id: 'p2', name: 'Tea' });
    const raw = JSON.stringify([rice, { id: 'broken' }, tea, rice, null, 'nope']);
    expect(parseSaved(raw).map((p) => p.id)).toEqual(['p1', 'p2']);
  });
});

describe('toggleSaved', () => {
  const rice = makeProduct({ id: 'p1', name: 'Rice' });
  const tea = makeProduct({ id: 'p2', name: 'Tea' });

  it('adds a new product to the front', () => {
    expect(toggleSaved([rice], tea).map((p) => p.id)).toEqual(['p2', 'p1']);
  });

  it('removes a product that is already saved', () => {
    expect(toggleSaved([rice, tea], rice).map((p) => p.id)).toEqual(['p2']);
  });

  it('does not mutate the input list', () => {
    const items = [rice];
    toggleSaved(items, tea);
    toggleSaved(items, rice);
    expect(items).toEqual([rice]);
  });
});

describe('isSaved', () => {
  it('matches by product id', () => {
    const items = [makeProduct({ id: 'p1' })];
    expect(isSaved(items, 'p1')).toBe(true);
    expect(isSaved(items, 'p2')).toBe(false);
    expect(isSaved([], 'p1')).toBe(false);
  });
});
