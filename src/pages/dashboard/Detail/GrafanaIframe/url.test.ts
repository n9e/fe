/** @jest-environment jsdom */
import { buildIframeSrc, mergeGrafanaSearch, readRange, sharedSearch } from './url';

jest.mock('@/utils/constant', () => ({ IS_ENT: false }));
jest.mock('@/utils/momentLocale', () => ({}));

const base = 'https://grafana.example/d/uid/name?var-host=old&var-env=prod&orgId=1&kiosk&refresh=1m#graph';
const range = { start: 'now-6h', end: 'now' };

it('overrides configured values by key, preserves kiosk, local defaults and the hash', () => {
  const params = new URLSearchParams('var-host=a&var-host=b&orgId=2&timezone=UTC&panelId=7&__page=4&viewMode=fullscreen&theme=dark&token=no');
  const src = buildIframeSrc(base, sharedSearch(params), range, 30, false);
  const url = new URL(src);
  expect(url.hash).toBe('#graph');
  expect(src).toMatch(/[?&]kiosk&/);
  expect(url.searchParams.getAll('var-host')).toEqual(['a', 'b']);
  expect(Object.fromEntries(url.searchParams)).toEqual({
    kiosk: '',
    'var-host': 'b',
    'var-env': 'prod',
    orgId: '2',
    timezone: 'UTC',
    panelId: '7',
    from: 'now-6h',
    to: 'now',
    refresh: '30s',
    theme: 'light',
  });
  const dark = new URL(buildIframeSrc(base.replace('kiosk', 'kiosk=tv'), '', range, 0, true));
  expect(dark.searchParams.get('theme')).toBe('dark');
  expect(dark.searchParams.get('kiosk')).toBe('tv');
  expect(dark.searchParams.has('refresh')).toBe(false);
});

it('keeps only Grafana view fields in a stable order without sorting repeated values', () => {
  const signature = (search: string) => sharedSearch(new URLSearchParams(search));
  expect(signature('?orgId=2&var-host=b&var-host=a&viewMode=fullscreen')).toBe(signature('?var-host=b&orgId=2&__page=3&var-host=a'));
  expect(signature('?var-host=a&var-host=b')).not.toBe(signature('?var-host=b&var-host=a'));
});

it('merges variables by name, drops closed panels and protects Nightingale controls', () => {
  const outer = '?var-env=prod&var-host=old&var-host=older&panelId=2&__page=3&viewMode=fullscreen&__refresh=30&from=now-1h&to=now&other=value';
  const inner = new URLSearchParams('var-host=b&var-host=a&orgId=2&timezone=UTC&from=1700000000123&to=now&__page=7&__refresh=5&theme=dark&refresh=1s&viewMode=x&__to=bad');
  const merged = mergeGrafanaSearch(outer, inner);
  expect(merged.getAll('var-host')).toEqual(['b', 'a']);
  expect(Object.fromEntries(merged)).toEqual({
    'var-env': 'prod',
    'var-host': 'a',
    orgId: '2',
    timezone: 'UTC',
    __from: '1700000000123',
    __to: 'now',
    __page: '3',
    viewMode: 'fullscreen',
    __refresh: '30',
    other: 'value',
  });
  const parsed = readRange(merged)!;
  expect(parsed.start.valueOf()).toBe(1700000000123);
  expect(new URL(buildIframeSrc(base, '', parsed, 0, false)).searchParams.get('from')).toBe('1700000000123');
});

it('keeps omitted selections and treats an explicit empty selection as an override', () => {
  const outer = '?var-env=prod&var-env=test&var-host=a&var-host=b';
  const merged = mergeGrafanaSearch(outer, new URLSearchParams('var-host=&var-zone=us'));
  expect(merged.getAll('var-env')).toEqual(['prod', 'test']);
  expect(merged.getAll('var-host')).toEqual(['']);
  expect(merged.get('var-zone')).toBe('us');
});

it.each(['kiosk', 'kiosk=', 'kiosk=tv'])('passes outer %s to Grafana only', (kiosk) => {
  const outer = new URLSearchParams(kiosk);
  const src = buildIframeSrc('https://grafana.example/d/uid/name', sharedSearch(outer), range, 0, false);
  expect(src).toContain(kiosk === 'kiosk=tv' ? '?kiosk=tv&' : '?kiosk&');
  expect(mergeGrafanaSearch(kiosk, new URLSearchParams('kiosk=other')).get('kiosk')).toBe(outer.get('kiosk'));
  expect(mergeGrafanaSearch('', new URLSearchParams('kiosk')).has('kiosk')).toBe(false);
});

it('prefers Nightingale ranges, accepts legacy bookmarks and ignores invalid or incomplete updates', () => {
  const legacy = 'from=now-6h&to=now';
  expect(readRange(new URLSearchParams(legacy))).toEqual(range);
  expect(readRange(new URLSearchParams(legacy + '&__from=now-1d/d&__to=now/d'))).toEqual({ start: 'now-1d/d', end: 'now/d' });
  expect(readRange(mergeGrafanaSearch(legacy, new URLSearchParams('from=bad&to=now')))).toEqual(range);
  expect(readRange(mergeGrafanaSearch(legacy, new URLSearchParams('from=now-2h')))).toEqual(range);
});
