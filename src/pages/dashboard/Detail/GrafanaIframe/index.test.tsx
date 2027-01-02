/** @jest-environment jsdom */
import React, { useState } from 'react';
import { act, render } from '@testing-library/react';
import { createMemoryHistory } from 'history';
import { Router } from 'react-router-dom';

import type { IRawTimeRange } from '@/components/TimeRangePicker/types';
import GrafanaIframe from './index';

jest.mock('@/utils/constant', () => ({ IS_ENT: false }));
jest.mock('@/utils/momentLocale', () => ({}));

const origin = 'https://grafana.example';
const url = origin + '/d/uid/name?kiosk';
const initialRange = { start: 'now-1h', end: 'now' };

beforeEach(() => localStorage.clear());

function setup(search = '', options: { sync?: boolean; embeddedSearch?: string; iframeUrl?: string; range?: IRawTimeRange } = {}) {
  const { sync = true, embeddedSearch, iframeUrl: configuredUrl = url } = options;
  const history = createMemoryHistory({ initialEntries: ['/dashboards/1' + search + '#anchor'] });
  const variables = jest.fn();
  const getDefaultRange = jest.fn(() => initialRange);
  let setRange: React.Dispatch<React.SetStateAction<IRawTimeRange>>;
  let setIntervalSeconds: React.Dispatch<React.SetStateAction<number | undefined>>;
  let currentRange: IRawTimeRange;
  function Page({ darkMode, iframeUrl }) {
    const [range, updateRange] = useState<IRawTimeRange>(options.range ?? initialRange);
    const [seconds, updateSeconds] = useState<number>();
    setRange = updateRange;
    setIntervalSeconds = updateSeconds;
    currentRange = range;
    return (
      <GrafanaIframe
        sync={sync}
        embeddedSearch={embeddedSearch}
        dev={false}
        iframeUrl={iframeUrl}
        range={range}
        getDefaultRange={getDefaultRange}
        onRangeSync={updateRange}
        intervalSeconds={seconds}
        onIntervalSync={updateSeconds}
        refreshLocalKey='refresh'
        darkMode={darkMode}
        onVariablesSync={variables}
      />
    );
  }
  const page = (darkMode = false, iframeUrl = configuredUrl) => (
    <Router history={history}>
      <Page darkMode={darkMode} iframeUrl={iframeUrl} />
    </Router>
  );
  const { container, rerender, unmount } = render(page());
  const frame = () => container.querySelector('iframe')!;
  const params = () => new URL(frame().src).searchParams;
  const send = (query: string, source = frame().contentWindow, sender = origin, pathname = new URL(frame().src).pathname) => {
    const data = { type: 'fc:dashboard-view-url-change', search: query, pathname };
    act(() => {
      window.dispatchEvent(new MessageEvent('message', { source, origin: sender, data }));
    });
  };
  return {
    history,
    frame,
    params,
    send,
    variables,
    getDefaultRange,
    unmount,
    range: () => currentRange,
    changeRange: (value: IRawTimeRange) => act(() => setRange(value)),
    refresh: (flag: string) => act(() => setRange((value) => ({ ...value, refreshFlag: flag }))),
    interval: (seconds?: number) => act(() => setIntervalSeconds(seconds)),
    update: (dark = false, iframeUrl = configuredUrl) => rerender(page(dark, iframeUrl)),
  };
}

it('uses shared multiselect and time values before the first message, even without injection', () => {
  const page = setup('?__from=now-6h&__to=now&var-host=a&var-host=b&__refresh=10');
  expect(page.params().getAll('var-host')).toEqual(['a', 'b']);
  expect(page.params().get('from')).toBe('now-6h');
  expect(page.params().get('refresh')).toBe('10s');
  expect(page.variables).toHaveBeenLastCalledWith([{ name: 'host', value: ['a', 'b'] }]);
  const before = page.frame();
  page.refresh('click');
  expect(page.frame()).not.toBe(before);
  page.changeRange({ start: 'now-12h', end: 'now' });
  expect(page.params().get('from')).toBe('now-12h');
  page.update(true);
  expect(page.params().get('theme')).toBe('dark');
  expect(page.params().getAll('var-host')).toEqual(['a', 'b']);
});

it('syncs defaults and zoom without navigating the frame, then reloads the latest view on demand', () => {
  const page = setup('?__page=4');
  const frame = page.frame();
  const src = frame.src;
  const child = frame.contentWindow;
  page.send('?var-zone=us&var-host=a&var-host=b');
  expect(page.variables).toHaveBeenLastCalledWith([
    { name: 'host', value: ['a', 'b'] },
    { name: 'zone', value: 'us' },
  ]);
  expect(page.history.action).toBe('REPLACE');
  expect(page.history.location.hash).toBe('#anchor');
  expect(page.history.location.search).toContain('__page=4');
  expect(page.history.location.search).toContain('var-host=a&var-host=b');
  page.send('?from=1700000000000&to=1700000010000&var-host=c&panelId=9');
  expect(page.range().start.valueOf()).toBe(1700000000000);
  expect(page.history.location.search).toContain('__to=1700000010000');
  expect(page.variables).toHaveBeenLastCalledWith([
    { name: 'host', value: 'c' },
    { name: 'zone', value: 'us' },
  ]);
  const replace = jest.spyOn(page.history, 'replace');
  page.send('?var-host=c&panelId=9&to=1700000010000&from=1700000000000');
  expect(replace).not.toHaveBeenCalled();
  expect(frame.src).toBe(src);
  expect(page.frame().contentWindow).toBe(child);

  page.refresh('first');
  expect(page.params().get('var-host')).toBe('c');
  expect(page.params().get('var-zone')).toBe('us');
  expect(page.params().get('panelId')).toBe('9');
  expect(page.params().get('from')).toBe('1700000000000');
  const refreshed = page.frame();
  page.refresh('second');
  expect(page.frame()).not.toBe(refreshed);
  page.send('?var-host=d&from=now-30m&to=now');
  expect(page.params().get('var-host')).toBe('c');
  page.update(true);
  expect(page.params().get('var-host')).toBe('d');
  expect(page.params().get('theme')).toBe('dark');
  expect(page.params().get('from')).toBe('now-30m');
  expect(page.params().has('panelId')).toBe(false);
  page.interval(30);
  expect(page.params().get('refresh')).toBe('30s');
  page.interval();
  expect(page.params().has('refresh')).toBe(false);
});

it('uses configured defaults, then link values, then reported values for both AI and reloads', () => {
  const iframeUrl = origin + '/d/uid/name?var-env=prod&var-host=default&var-zone=us&var-zone=eu&kiosk=tv&panelId=9';
  const page = setup('?var-host=a&var-host=b&var-team=ops&kiosk', { iframeUrl });
  const child = page.frame().contentWindow;
  expect(page.params().getAll('var-host')).toEqual(['a', 'b']);
  expect(page.params().get('panelId')).toBe('9');
  expect(page.frame().src).toMatch(/[?&]kiosk&/);
  expect(page.variables).toHaveBeenLastCalledWith([
    { name: 'env', value: 'prod' },
    { name: 'host', value: ['a', 'b'] },
    { name: 'team', value: 'ops' },
    { name: 'zone', value: ['us', 'eu'] },
  ]);
  page.send('?var-host=c&var-host=d&var-zone=&panelId=9');
  page.send('?from=now-30m&to=now');
  expect(page.frame().contentWindow).toBe(child);
  expect(page.variables).toHaveBeenLastCalledWith([
    { name: 'env', value: 'prod' },
    { name: 'host', value: ['c', 'd'] },
    { name: 'team', value: 'ops' },
    { name: 'zone', value: '' },
  ]);
  expect(new URLSearchParams(page.history.location.search).getAll('var-host')).toEqual(['c', 'd']);
  page.refresh('click');
  expect(page.params().get('var-env')).toBe('prod');
  expect(page.params().getAll('var-host')).toEqual(['c', 'd']);
  expect(page.params().get('var-team')).toBe('ops');
  expect(page.params().getAll('var-zone')).toEqual(['']);
  expect(page.params().has('panelId')).toBe(false);
  expect(page.frame().src).toMatch(/[?&]kiosk&/);
});

it('keeps a configured panel until the iframe reports its closure, even with no outer URL change', () => {
  const page = setup('', { iframeUrl: url + '&panelId=7' });
  page.update(true);
  expect(page.params().get('panelId')).toBe('7');
  const child = page.frame().contentWindow;
  page.send('');
  expect(page.frame().contentWindow).toBe(child);
  expect(page.history.location.search).toBe('');
  page.update(false);
  expect(page.params().has('panelId')).toBe(false);
});

it('ignores fullscreen and key reordering but follows navigation, including a return to the original src', () => {
  const page = setup('?from=now-6h&to=now&var-host=a&orgId=2');
  expect(page.params().get('from')).toBe('now-6h');
  expect(page.range().start).toBe('now-6h');
  expect(page.history.location.search).toContain('__from=now-6h');
  expect(new URLSearchParams(page.history.location.search).has('from')).toBe(false);
  const original = page.frame().contentWindow;
  page.send('?var-host=b&orgId=2&from=now-6h&to=now');
  act(() => page.history.replace('?viewMode=fullscreen&__from=now-6h&orgId=2&__to=now&var-host=b'));
  act(() => page.history.replace('?__page=5&var-host=b&orgId=2&__from=now-6h&__to=now'));
  expect(page.frame().contentWindow).toBe(original);
  act(() => page.history.push('?var-host=a&orgId=2&__from=now-6h&__to=now'));
  expect(page.frame().contentWindow).not.toBe(original);
  act(() => page.history.push('?var-host=c&__from=now-3h&__to=now&__refresh=5'));
  expect(page.params().get('var-host')).toBe('c');
  expect(page.range().start).toBe('now-3h');
  expect(page.params().get('refresh')).toBe('5s');
  act(() => page.history.goBack());
  expect(page.range().start).toBe('now-6h');
  expect(page.params().has('refresh')).toBe(false);
  expect(page.variables).toHaveBeenLastCalledWith([{ name: 'host', value: 'a' }]);
  act(() => page.history.goForward());
  expect(page.params().get('var-host')).toBe('c');
});

it('reads the latest dashboard range when navigation removes the initial share link time', () => {
  const page = setup('?__from=now-6h&__to=now', { range: { start: 'now-6h', end: 'now' } });
  expect(page.getDefaultRange).not.toHaveBeenCalled();
  page.getDefaultRange.mockReturnValue({ start: 'now-2h', end: 'now' });
  act(() => page.history.push('/dashboards/1?__page=2'));
  expect(page.range().start).toBe('now-2h');
  expect(page.params().get('from')).toBe('now-2h');
  act(() => page.history.goBack());
  expect(page.params().get('from')).toBe('now-6h');
  page.getDefaultRange.mockReturnValue(initialRange);
  act(() => page.history.goForward());
  expect(page.range()).toEqual(initialRange);
  expect(page.params().get('from')).toBe('now-1h');
  expect(page.getDefaultRange).toHaveBeenCalledTimes(2);
});

it('restores the default range and cached refresh on navigation back to an unfiltered view', () => {
  localStorage.setItem('refresh', '30');
  const page = setup();
  expect(page.params().get('refresh')).toBe('30s');
  act(() => page.history.push('?__from=now-2h&__to=now&__refresh=0'));
  expect(page.range().start).toBe('now-2h');
  expect(page.params().has('refresh')).toBe(false);
  act(() => page.history.goBack());
  expect(page.params().get('from')).toBe('now-1h');
  expect(page.range()).toEqual(initialRange);
  expect(page.params().get('refresh')).toBe('30s');
});

it('keeps the URL, AI variables and reload state intact when the same frame leaves the dashboard', () => {
  const search = '?var-host=a&orgId=1&timezone=UTC&panelId=7';
  const page = setup(search);
  const child = page.frame().contentWindow;
  page.variables.mockClear();
  page.send('?var-host=b&from=now-6h&to=now&panelId=8', child, origin, '/d/other/name');
  page.send('', child, origin, '/login');
  expect(page.history.location.search).toBe(search);
  expect(page.range()).toEqual(initialRange);
  expect(page.variables).not.toHaveBeenCalled();
  page.refresh('click');
  expect(page.params().get('var-host')).toBe('a');
  expect(page.params().get('panelId')).toBe('7');
  expect(page.params().get('from')).toBe('now-1h');
});

it('rejects stale frames, foreign origins and oversized messages and removes the listener on unmount', () => {
  const page = setup();
  const oldWindow = page.frame().contentWindow;
  page.update(false, origin + '/d/other');
  page.variables.mockClear();
  page.send('?var-host=old', oldWindow);
  page.send('?var-host=foreign', page.frame().contentWindow, 'https://other.example');
  page.send('?var-host=' + 'x'.repeat(65536));
  expect(page.variables).not.toHaveBeenCalled();
  expect(page.history.location.search).toBe('');
  const remove = jest.spyOn(window, 'removeEventListener');
  page.unmount();
  expect(remove).toHaveBeenCalledWith('message', expect.any(Function));
  remove.mockRestore();
});

it.each([undefined, '?var-host=embedded'])('keeps the original isolated rendering path for preview, built-in and embedded dashboards (%s)', (search) => {
  localStorage.setItem('refresh', '30');
  const add = jest.spyOn(window, 'addEventListener');
  const page = setup('?var-host=outer', { sync: false, embeddedSearch: search });
  expect(add).not.toHaveBeenCalledWith('message', expect.any(Function));
  add.mockRestore();
  expect(page.params().get('var-host')).toBe(search ? 'embedded' : null);
  expect(page.params().get('refresh')).toBe(search ? null : '30s');
  page.send('?var-host=inner');
  expect(page.variables).not.toHaveBeenCalled();
  expect(page.history.location.search).toBe('?var-host=outer');
});
