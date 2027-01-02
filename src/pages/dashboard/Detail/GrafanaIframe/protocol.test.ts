/** @jest-environment jsdom */
import { getVariables, readMessage } from './protocol';

const data = { type: 'fc:dashboard-view-url-change', pathname: '/d/metrics/cpu', search: '?var-host=a' };
const url = 'https://grafana.example/d/metrics/cpu';
const message = (payload: unknown = data, origin = 'https://grafana.example') => new MessageEvent('message', { source: window, origin, data: payload });

it('accepts only the current frame and configured HTTP(S) origin', () => {
  expect(readMessage(message(), window, url, false)?.get('var-host')).toBe('a');
  expect(readMessage(message(), null, url, false)).toBeUndefined();
  const other = document.body.appendChild(document.createElement('iframe'));
  expect(readMessage(message(), other.contentWindow, url, false)).toBeUndefined();
  other.remove();
  expect(readMessage(message(data, 'https://grafana.example.other'), window, url, true)).toBeUndefined();
  expect(readMessage(message(data, 'null'), window, 'data:text/html,hello', true)).toBeUndefined();
  expect(readMessage(message(data, window.location.origin), window, '/grafana/d/metrics', false)).toBeDefined();
});

it('only aliases loopback names in development, keeping the scheme and port', () => {
  const localUrl = 'http://localhost:3000/d/metrics';
  const event = message(data, 'http://127.0.0.1:3000');
  expect(readMessage(event, window, localUrl, false)).toBeUndefined();
  expect(readMessage(event, window, localUrl, true)).toBeDefined();
  expect(readMessage(event, window, 'https://localhost:3000', true)).toBeUndefined();
  expect(readMessage(event, window, 'http://localhost:3001', true)).toBeUndefined();
  expect(readMessage(message(data, 'http://localhost:3000'), window, 'http://127.0.0.1:3000', true)).toBeDefined();
});

it.each(['/d/metrics', '/d/metrics/', '/grafana/d/metrics/renamed', '/grafana/d-solo/metrics/cpu'])('accepts the same dashboard UID at %s', (pathname) => {
  expect(readMessage(message({ ...data, pathname }), window, url, false)?.get('var-host')).toBe('a');
});

it.each(['/d/metrics2/cpu', '/grafana/d/other/cpu', '/d/Metrics/cpu', '/d-solo/other/cpu', '/login', '/explore', '/d/'])(
  'ignores same-origin navigation away from the configured dashboard to %s',
  (pathname) => {
    expect(readMessage(message({ ...data, pathname }), window, 'https://grafana.example/grafana/d/metrics/cpu?kiosk', false)).toBeUndefined();
  },
);

it('keeps custom entry URLs without a dashboard UID compatible with the existing protocol', () => {
  expect(readMessage(message(), window, 'https://grafana.example/custom?redirect=/d/other', false)?.get('var-host')).toBe('a');
});

it.each([null, 'bad', {}, { ...data, type: 'other' }, { ...data, search: [] }, { ...data, pathname: '' }, { ...data, extra: 'unexpected' }])(
  'rejects invalid message %#',
  (payload) => {
    expect(readMessage(message(payload), window, url, false)).toBeUndefined();
  },
);

it('limits the entire UTF-8 message to 64 KiB', () => {
  const search = data.search + 'a'.repeat(65536 - JSON.stringify(data).length);
  expect(readMessage(message({ ...data, search }), window, url, false)).toBeDefined();
  expect(readMessage(message({ ...data, search: search + 'a' }), window, url, false)).toBeUndefined();
  expect(readMessage(message({ ...data, search: '界'.repeat(23000) }), window, url, false)).toBeUndefined();
  expect(readMessage(message({ ...data, pathname: '/' + 'a'.repeat(65536) }), window, url, false)).toBeUndefined();
});

it('groups multiselect variables and keeps empty, encoded and special names', () => {
  expect(getVariables(new URLSearchParams('?var-host=a&var-zone=a%2Bb&var-host=b&var-empty=&var-__proto__=ok&var-=no&orgId=1'))).toEqual([
    { name: 'host', value: ['a', 'b'] },
    { name: 'zone', value: 'a+b' },
    { name: 'empty', value: '' },
    { name: '__proto__', value: 'ok' },
  ]);
});
