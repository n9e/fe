/** @jest-environment jsdom */
import React from 'react';
import { Form } from 'antd';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

import { FullscreenContext } from '../FullscreenButton/context';
import LogRefresh, { LogRefreshProvider, useLogLoadMore, useLogRefreshQuery, FullscreenRefreshSlot } from './index';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('../../constants', () => ({ NAME_SPACE: 'log_explorer' }));

let form: ReturnType<typeof Form.useForm>[0];
let request: ReturnType<typeof useLogRefreshQuery>;
const fetch = jest.fn();
const scrollToTop = jest.fn();
const append = jest.fn();
const bottom = jest.fn(() => true);

function Results({ fullscreen, clustering }: { fullscreen: boolean; clustering: boolean }) {
  request = useLogRefreshQuery(clustering);
  const { refreshFlag, consumeKeepScroll } = request;
  function loadLogs() {
    if (!refreshFlag) return;
    const keepScroll = consumeKeepScroll();
    const query = form.getFieldValue('query');
    if (fetch(query) !== false && query.sql !== 'invalid' && !keepScroll) scrollToTop();
  }
  React.useEffect(loadLogs, [refreshFlag]);
  const scroll = useLogLoadMore(append.mock.calls.length ? 'batch-2' : 'batch-1', false, bottom, append);
  return (
    <FullscreenContext.Provider value={{ viewModalVisible: fullscreen, setViewModalVisible: jest.fn() }}>
      <div data-testid='results' onScrollCapture={scroll.onScrollCapture}>
        <button type='button' onClick={loadLogs}>
          Reload results
        </button>
        <FullscreenRefreshSlot />
        {scroll.resultsFooter}
      </div>
    </FullscreenContext.Provider>
  );
}

function Fixture({
  enabled = true,
  active = true,
  submitted = true,
  loading = false,
  fullscreen = false,
  clustering = false,
  snapRangeRef = { current: {} },
}: {
  enabled?: boolean;
  active?: boolean;
  submitted?: boolean;
  loading?: boolean;
  fullscreen?: boolean;
  clustering?: boolean;
  snapRangeRef?: React.RefObject<{ from?: number; to?: number }>;
} = {}) {
  const [instance] = Form.useForm();
  form = instance;
  return (
    <LogRefreshProvider active={active} enabled={enabled}>
      <Form
        form={form}
        initialValues={{ datasourceValue: 10, refreshFlag: submitted ? 'search' : undefined, query: { syntax: 'sql', sql: 'SELECT 1', range: { start: 'now-5m', end: 'now' } } }}
      >
        <Form.Item name='datasourceValue' hidden>
          <div />
        </Form.Item>
        <Form.Item name='refreshFlag' hidden>
          <div />
        </Form.Item>
        <Form.Item name={['query', 'syntax']} hidden>
          <div />
        </Form.Item>
        <Form.Item name={['query', 'sql']} hidden>
          <div />
        </Form.Item>
        <Form.Item name={['query', 'sqlVizType']} hidden>
          <div />
        </Form.Item>
        <Form.Item name={['query', 'keys', 'valueKey']} hidden>
          <div />
        </Form.Item>
        <Form.Item name={['query', 'range']} hidden>
          <div />
        </Form.Item>
        <Form.Item name={['query', 'filters']} hidden>
          <div />
        </Form.Item>
        <LogRefresh before={<button type='button'>SQL preview</button>} loading={loading} snapRangeRef={snapRangeRef} />
        <Results fullscreen={fullscreen} clustering={clustering} />
      </Form>
    </LogRefreshProvider>
  );
}

async function advance(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

async function start(props: React.ComponentProps<typeof Fixture> = {}) {
  const view = render(<Fixture {...props} />);
  await advance(0);
  fireEvent.click(screen.getByRole('button', { name: /Off/ }));
  await advance(100);
  fireEvent.click(screen.getByRole('menuitem', { name: /^5s/ }));
  await advance(0);
  expect(fetch).toHaveBeenCalledTimes(2);
  return view;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
});
afterEach(() => {
  cleanup();
  jest.useRealTimers();
});

test('only shows the interval while idle and loading and starts the next interval after the request ends', async () => {
  const view = await start();
  const expectIntervalOnly = () => {
    expect(screen.getByRole('button', { name: /5s/ })).toBeEnabled();
    expect(document.querySelector('.auto-refresh-trigger, .auto-refresh-label, .auto-refresh-reserve')).toBeNull();
  };
  expectIntervalOnly();
  view.rerender(<Fixture loading />);
  expectIntervalOnly();
  await advance(12000);
  expect(fetch).toHaveBeenCalledTimes(2);
  view.rerender(<Fixture />);
  await advance(4999);
  expect(fetch).toHaveBeenCalledTimes(2);
  await advance(1);
  expect(fetch).toHaveBeenCalledTimes(3);
});

test('keeps SQL preview next to refresh and available when refresh is hidden', async () => {
  const view = await start();
  expect(screen.getByText('SQL preview').closest('.auto-refresh-adjacent--before')).not.toBeNull();
  view.rerender(<Fixture enabled={false} />);
  expect(screen.getByText('SQL preview')).toBeEnabled();
  expect(document.querySelector('.auto-refresh-container')).toBeNull();
  await advance(15000);
  expect(fetch).toHaveBeenCalledTimes(2);
  view.rerender(<Fixture />);
  expect(screen.getByRole('button', { name: /Off/ })).toBeInTheDocument();
});

test('only the scheduled request keeps scroll when sorting or reloading a histogram bucket', async () => {
  const snapRangeRef = { current: {} };
  await start({ snapRangeRef });
  expect(scrollToTop).toHaveBeenCalledTimes(2);
  await advance(5000);
  const flag = request.refreshFlag;
  expect(scrollToTop).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByText('Reload results'));
  expect(scrollToTop).toHaveBeenCalledTimes(3);
  expect(request.refreshFlag).toBe(flag);
  await advance(5000);
  expect(scrollToTop).toHaveBeenCalledTimes(3);
  snapRangeRef.current = { from: 100, to: 200 };
  fireEvent.click(screen.getByText('Reload results'));
  expect(scrollToTop).toHaveBeenCalledTimes(4);
  expect(fetch).toHaveBeenCalledTimes(6);
});

test('a failed poll cannot leave scroll preservation enabled after switching off', async () => {
  await start();
  fetch.mockReturnValueOnce(false);
  await advance(5000);
  fireEvent.click(screen.getByRole('button', { name: /5s/ }));
  await advance(100);
  fireEvent.click(screen.getByRole('menuitem', { name: /^Off/ }));
  fireEvent.click(screen.getByText('Reload results'));
  await advance(5000);
  expect(scrollToTop).toHaveBeenCalledTimes(3);
  expect(fetch).toHaveBeenCalledTimes(4);
});

test('a reload started before the poll resolves still resets scroll', async () => {
  await start();
  fetch.mockImplementationOnce(() => {
    fireEvent.click(screen.getByText('Reload results'));
  });
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(scrollToTop).toHaveBeenCalledTimes(3);
});

test('a failed tick keeps the original interval without immediately retrying', async () => {
  await start();
  fetch.mockReturnValueOnce(false);
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(screen.getByRole('button', { name: /5s/ })).toBeEnabled();
  await advance(4999);
  expect(fetch).toHaveBeenCalledTimes(3);
  await advance(1);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining({ sql: 'SELECT 1' }));
  expect(form.getFieldValue('refreshFlag')).toBe('search');
});

test('polling is available after the first submission even if the request fails', async () => {
  render(<Fixture submitted={false} />);
  await advance(0);
  expect(screen.getByRole('button', { name: /Off/ })).toBeDisabled();
  expect(fetch).not.toHaveBeenCalled();
  fetch.mockReturnValueOnce(false);
  act(() => form.setFieldsValue({ refreshFlag: 'first' }));
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(scrollToTop).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /Off/ })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: /Off/ }));
  await advance(100);
  fireEvent.click(screen.getByRole('menuitem', { name: /^5s/ }));
  expect(fetch).toHaveBeenCalledTimes(2);
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(3);
});

test('a histogram bucket selection disarms polling when the results start loading', async () => {
  const snapRangeRef = { current: {} };
  const view = await start({ snapRangeRef });
  snapRangeRef.current = { from: 100, to: 200 };
  // Even before the result loading state reaches the toolbar, a tick must not fetch this bucket.
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(2);
  view.rerender(<Fixture snapRangeRef={snapRangeRef} loading />);
  view.rerender(<Fixture snapRangeRef={snapRangeRef} />);
  await advance(10000);
  expect(screen.getByRole('button', { name: /Off/ })).toBeDisabled();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('only a new submission replaces the saved query when the toolbar rerenders', async () => {
  const view = await start();
  act(() => form.setFieldsValue({ refreshFlag: 'second', query: { sql: 'SELECT 2' } }));
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(4);
  act(() => form.setFieldsValue({ query: { sql: 'SELECT 3' } }));
  view.rerender(<Fixture fullscreen />);
  await advance(10000);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining({ sql: 'SELECT 2' }));
});

test('edits suspend polling until resubmission and failed queries retry at the selected interval', async () => {
  await start();
  act(() => form.setFieldsValue({ query: { sql: 'SELECT unfinished' } }));
  expect(screen.getByRole('button', { name: /5s/ })).toBeDisabled();
  await advance(10000);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(form.getFieldValue('refreshFlag')).toBe('search');
  act(() => form.setFieldsValue({ query: { sql: 'SELECT 1' } }));
  await advance(6000);
  expect(fetch).toHaveBeenCalledTimes(2);
  act(() => form.setFieldsValue({ refreshFlag: 'bad', query: { sql: 'invalid' } }));
  expect(screen.getByRole('button', { name: /5s/ })).toBeEnabled();
  await advance(4999);
  expect(fetch).toHaveBeenCalledTimes(3);
  await advance(1);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining({ sql: 'invalid' }));
  act(() => form.setFieldsValue({ refreshFlag: 'fixed', query: { sql: 'SELECT 2' } }));
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(6);
  expect(fetch).toHaveBeenLastCalledWith(expect.objectContaining({ sql: 'SELECT 2' }));
  expect(form.getFieldValue('refreshFlag')).toBe('fixed');
});

test('switching query syntax disarms polling and editing a filter suspends the new interval', async () => {
  await start();
  act(() => form.setFieldsValue({ refreshFlag: 'next', query: { syntax: 'kuery', filters: [] } }));
  await advance(6000);
  expect(screen.getByRole('button', { name: /Off/ })).toBeInTheDocument();
  expect(fetch).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByRole('button', { name: /Off/ }));
  await advance(100);
  fireEvent.click(screen.getByRole('menuitem', { name: /^5s/ }));
  await advance(0);
  act(() => form.setFieldsValue({ query: { filters: [{ key: 'level', value: 'WARN' }] } }));
  await advance(6000);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(screen.getByRole('button', { name: /5s/ })).toBeDisabled();
});

test('waits while the tab is inactive or loading, uses one timer in fullscreen and stops when hidden', async () => {
  const view = await start();
  view.rerender(<Fixture active={false} />);
  await advance(15000);
  view.rerender(<Fixture loading />);
  await advance(15000);
  expect(fetch).toHaveBeenCalledTimes(2);
  view.rerender(<Fixture fullscreen />);
  expect(screen.getByTestId('results').querySelectorAll('.auto-refresh-container')).toHaveLength(1);
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(3);
  view.rerender(<Fixture enabled={false} />);
  await advance(15000);
  expect(document.querySelector('.auto-refresh-container')).toBeNull();
  expect(fetch).toHaveBeenCalledTimes(3);
  view.rerender(<Fixture />);
  expect(screen.getByRole('button', { name: /Off/ })).toBeInTheDocument();
});

test('scrolling does not stop polling, explicit history loading does', async () => {
  await start();
  fireEvent.scroll(screen.getByTestId('results'));
  expect(append).not.toHaveBeenCalled();
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByText('refresh.pauseMore'));
  expect(append).toHaveBeenCalledTimes(1);
  await advance(10000);
  expect(fetch).toHaveBeenCalledTimes(3);
  fireEvent.scroll(screen.getByTestId('results'));
  expect(append).toHaveBeenCalledTimes(2);
});

test('changing the page or page size stops polling without fetching page one again', async () => {
  await start();
  act(() => request.onPageChange());
  await advance(10000);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('button', { name: /Off/ })).toBeInTheDocument();
});

test('clustering switches polling off, allows normal scrolling and requires manual restart after leaving', async () => {
  const view = await start();
  view.rerender(<Fixture clustering />);
  expect(screen.getByRole('button', { name: /Off/ })).toBeDisabled();
  expect(screen.queryByText('refresh.pauseMore')).toBeNull();
  fireEvent.scroll(screen.getByTestId('results'));
  expect(append).toHaveBeenCalledTimes(1);
  await advance(10000);
  expect(fetch).toHaveBeenCalledTimes(2);
  view.rerender(<Fixture />);
  expect(screen.getByRole('button', { name: /Off/ })).toBeEnabled();
  await advance(10000);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('restoring a clustering view starts with refresh disabled even in fullscreen', async () => {
  render(<Fixture clustering fullscreen />);
  await advance(0);
  expect(screen.getByRole('button', { name: /Off/ })).toBeDisabled();
});

test('an empty required value field suspends only SQL timeseries polling until it is filled', async () => {
  await start();
  act(() => form.setFieldsValue({ query: { sqlVizType: 'timeseries', keys: { valueKey: [] } } }));
  expect(screen.getByRole('button', { name: /5s/ })).toBeDisabled();
  await advance(10000);
  expect(fetch).toHaveBeenCalledTimes(2);
  act(() => form.setFieldsValue({ query: { keys: { valueKey: ['total'] } } }));
  expect(screen.getByRole('button', { name: /5s/ })).toBeEnabled();
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(3);
  act(() => form.setFieldsValue({ query: { sqlVizType: 'table', keys: { valueKey: [] } } }));
  await advance(5000);
  expect(fetch).toHaveBeenCalledTimes(4);
});

test('a fixed range or cleared submission disarms the timer', async () => {
  await start();
  act(() => form.setFieldsValue({ refreshFlag: 'fixed', query: { range: { start: 100, end: 200 } } }));
  await advance(12000);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(screen.getByRole('button', { name: /Off/ })).toBeDisabled();
  act(() => form.setFieldsValue({ refreshFlag: undefined }));
  await advance(12000);
  expect(fetch).toHaveBeenCalledTimes(3);
});
