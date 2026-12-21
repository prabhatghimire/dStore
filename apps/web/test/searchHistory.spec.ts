import { MAX_SEARCH_HISTORY, parseHistory, pushHistory, removeHistory } from '../src/lib/searchHistory';

describe('parseHistory', () => {
  it('returns an empty list for missing or corrupt storage', () => {
    expect(parseHistory(null)).toEqual([]);
    expect(parseHistory('')).toEqual([]);
    expect(parseHistory('{not json')).toEqual([]);
    expect(parseHistory('{"items":[]}')).toEqual([]);
  });

  it('keeps strings, trims them and drops empty or duplicate entries', () => {
    const raw = JSON.stringify([' rice ', 'Tea', 'RICE', '', 42, null, 'oil']);
    expect(parseHistory(raw)).toEqual(['rice', 'Tea', 'oil']);
  });

  it('caps the list', () => {
    const raw = JSON.stringify(Array.from({ length: 20 }, (_, i) => `query ${i}`));
    expect(parseHistory(raw)).toHaveLength(MAX_SEARCH_HISTORY);
  });
});

describe('pushHistory', () => {
  it('adds the newest query to the front', () => {
    expect(pushHistory(['tea'], 'rice')).toEqual(['rice', 'tea']);
  });

  it('trims, ignores empty queries and moves repeats to the front', () => {
    expect(pushHistory(['tea'], '   ')).toEqual(['tea']);
    expect(pushHistory(['tea', 'rice'], ' RICE ')).toEqual(['RICE', 'tea']);
  });

  it('caps the list', () => {
    expect(pushHistory(['a', 'b', 'c'], 'd', 2)).toEqual(['d', 'a']);
  });

  it('does not mutate the input list', () => {
    const history = ['tea'];
    pushHistory(history, 'rice');
    expect(history).toEqual(['tea']);
  });
});

describe('removeHistory', () => {
  it('removes a query case-insensitively', () => {
    expect(removeHistory(['Tea', 'rice'], ' tea ')).toEqual(['rice']);
    expect(removeHistory(['tea'], 'missing')).toEqual(['tea']);
  });
});
