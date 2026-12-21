import { telHref } from '../src/lib/contact';

describe('telHref', () => {
  it('builds a tel link from digits, spaces and formatting', () => {
    expect(telHref('01-4444444')).toBe('tel:014444444');
    expect(telHref('+977 9800 000 000')).toBe('tel:+9779800000000');
    expect(telHref('(01) 555-1234')).toBe('tel:015551234');
  });

  it('returns null when no number is configured', () => {
    expect(telHref('')).toBeNull();
    expect(telHref('   ')).toBeNull();
    expect(telHref(null)).toBeNull();
    expect(telHref(undefined)).toBeNull();
  });
});
