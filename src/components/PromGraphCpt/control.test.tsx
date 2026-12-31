/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { VirtuosoMockContext } from 'react-virtuoso';
import PromQLInputNG from '@/components/PromQLInputNG';
import PromGraph from './index';
import Table from './Table';
import moment from 'moment';
import { getPromData } from './services';
import { parseRange } from '@/components/TimeRangePicker';

jest.mock('./services', () => ({ getPromData: jest.fn() }));
jest.mock('@/utils/momentLocale', () => ({}));
jest.mock('@/utils/constant', () => ({ N9E_PATHNAME: 'n9e' }));
jest.mock(
  './components/Panel',
  () =>
    ({ children }: any) =>
      children,
);
jest.mock('./locale', () => ({}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@/App', () => ({ CommonStateContext: require('react').createContext({ datasourceList: [] }) }));
jest.mock('@/pages/dashboard/Components/UnitPicker', () => () => null);
jest.mock('@/pages/alertRules/List/utils', () => ({ downloadFile: jest.fn() }));
jest.mock('./components/TimeSeries', () => (props: any) => (
  <div data-testid='graph-data' data-time={JSON.stringify(props.time)}>
    {JSON.stringify(props.series)}
  </div>
));
jest.mock('@/pages/dashboard/Renderer/datasource/utils', () => ({ completeBreakpoints: (_step: number, values: any) => values }));
jest.mock('./components/GraphStandardOptions', () => () => null);
jest.mock('@/components/TimeRangePicker', () => ({
  __esModule: true,
  default: (props: any) => <button onClick={() => props.onChange({ start: 'now-2h', end: 'now' })}>change range</button>,
  parseRange: jest.fn(() => ({ start: new Date(0), end: new Date(100000) })),
  isMathString: jest.requireActual('@/components/TimeRangePicker/utils').isMathString,
  timeRangeUnix: jest.requireActual('@/components/TimeRangePicker/utils').timeRangeUnix,
}));
jest.mock('@/components/PromQLInput/BuiltinMetrics', () => () => null);
const mockEditorTrigger = jest.fn();
const mockEditorFocus = jest.fn();
const mockEditorSetValue = jest.fn();
jest.mock('@fc-components/monaco-editor', () => ({
  PromQLMonacoEditor: (props: any) => {
    const React = require('react');
    const editorValue = React.useRef(props.value || '');
    const onChange = React.useRef(props.onChange);
    onChange.current = props.onChange;
    const editor = React.useRef({
      trigger: mockEditorTrigger,
      focus: mockEditorFocus,
      getValue: () => editorValue.current,
      setValue: (next: string) => {
        mockEditorSetValue(next);
        editorValue.current = next;
        onChange.current(next);
      },
      onKeyDown: () => undefined,
    });
    React.useEffect(() => props.editorDidMount(editor.current), []);
    return (
      <input
        aria-label='query draft'
        value={props.value || ''}
        onChange={(event) => {
          editorValue.current = event.target.value;
          props.onChange(event.target.value);
        }}
        onBlur={props.onBlur}
      />
    );
  },
}));
jest.mock('antd', () => ({
  ...jest.requireActual('antd'),
  Table: ({ dataSource, scroll }: any) => <div data-scroll-y={scroll?.y}>{JSON.stringify(dataSource)}</div>,
}));

const response = (name: string) => ({ resultType: 'vector', result: [{ metric: { __name__: name }, value: [1, '1'], values: [[1, '1']] }] });
let requests: Array<{ resolve: (value: any) => void; reject: (error: Error) => void }>;
beforeEach(() => {
  requests = [];
  mockEditorTrigger.mockClear();
  mockEditorFocus.mockClear();
  mockEditorSetValue.mockClear();
  (parseRange as jest.Mock).mockReturnValue({ start: new Date(0), end: new Date(100000) });
  (getPromData as jest.Mock).mockImplementation(() => new Promise((resolve, reject) => requests.push({ resolve, reject })));
});

it('shows the metrics tooltip on mouse movement only and hides it when opening the explorer', async () => {
  render(<PromQLInputNG datasourceValue={1} showGlobalMetrics />);
  const button = screen.getByRole('button', { name: 'promQLInput:browseMetrics' });
  fireEvent.focus(button);
  expect(screen.queryByRole('tooltip')).toBeNull();
  fireEvent.mouseMove(button);
  await screen.findByRole('tooltip');
  fireEvent.click(button);
  await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  fireEvent.mouseMove(button);
  expect(screen.queryByRole('tooltip')).toBeNull();
});

it('inserts the selected metric with one Monaco type command and refocuses the editor', async () => {
  const metric = 'http_request_duration_seconds_bucket';
  jest.mocked(getPromData).mockResolvedValueOnce([metric]);
  render(
    <VirtuosoMockContext.Provider value={{ viewportHeight: 320, itemHeight: 32 }}>
      <PromQLInputNG datasourceValue={1} showGlobalMetrics value='sum(up)' />
    </VirtuosoMockContext.Provider>,
  );

  fireEvent.click(screen.getByRole('button', { name: 'promQLInput:browseMetrics' }));
  fireEvent.click(await screen.findByText(metric));

  expect(mockEditorTrigger).toHaveBeenCalledTimes(1);
  expect(mockEditorTrigger).toHaveBeenCalledWith('metricsExplorer', 'type', { text: metric });
  expect(mockEditorFocus).toHaveBeenCalledTimes(1);
  expect(mockEditorSetValue).not.toHaveBeenCalled();
});

it('resets the model only for a new token and does not report it as a user edit', () => {
  const onChange = jest.fn();
  const view = render(<PromQLInputNG datasourceValue={1} value='up' modelResetToken={0} onChange={onChange} />);

  view.rerender(<PromQLInputNG datasourceValue={1} value='sum(up)' modelResetToken={1} onChange={onChange} />);

  expect(mockEditorSetValue).toHaveBeenCalledWith('sum(up)');
  expect(onChange).not.toHaveBeenCalled();

  view.rerender(<PromQLInputNG datasourceValue={1} value='rate(up[5m])' modelResetToken={1} onChange={onChange} />);
  expect(mockEditorSetValue).toHaveBeenCalledTimes(1);
});

it('keeps history selections on the editor undoable update path', () => {
  const view = render(<PromGraph datasourceValue={1} promQL='up' />);

  view.rerender(<PromGraph datasourceValue={1} promQL='rate(up[5m])' />);

  expect(mockEditorSetValue).not.toHaveBeenCalled();
});

it('uses the external range end for instant queries and refreshes the same historical window', () => {
  const initial = { start: moment.unix(100), end: moment.unix(200) };
  const view = render(<PromGraph datasourceValue={1} promQL='up' defaultTime={initial} />);
  expect(jest.mocked(getPromData).mock.calls.at(-1)?.[1]).toEqual(expect.objectContaining({ time: 200 }));
  const changed = { start: moment.unix(300), end: moment.unix(400) };
  view.rerender(<PromGraph datasourceValue={1} promQL='up' defaultTime={changed} />);
  expect(jest.mocked(getPromData).mock.calls.at(-1)?.[1]).toEqual(expect.objectContaining({ time: 400 }));
  const count = jest.mocked(getPromData).mock.calls.length;
  view.rerender(<PromGraph datasourceValue={1} promQL='up' defaultTime={{ ...changed, refreshFlag: 'again' }} />);
  expect(jest.mocked(getPromData).mock.calls.length).toBeGreaterThan(count);
  expect(jest.mocked(getPromData).mock.calls.at(-1)?.[1]).toEqual(expect.objectContaining({ time: 400 }));
});

it('re-queries instant results when switching between relative end times in resultsOnly mode and clamps future end times', () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(4200000);
  const momentClock = jest.spyOn(moment, 'now').mockReturnValue(4200000);
  try {
    const page = render(<PromGraph datasourceValue={1} promQL='up' defaultTime={{ start: 'now-1h', end: 'now-5m' }} resultsOnly={{ refreshFlag: 'first' }} />);
    expect(jest.mocked(getPromData).mock.calls.at(-1)?.[1]).toEqual(expect.objectContaining({ time: 3900 }));
    const countAfterFirst = jest.mocked(getPromData).mock.calls.length;
    page.rerender(<PromGraph datasourceValue={1} promQL='up' defaultTime={{ start: 'now-1h', end: 'now-10m' }} resultsOnly={{ refreshFlag: 'first' }} />);
    expect(jest.mocked(getPromData).mock.calls.length).toBeGreaterThan(countAfterFirst);
    expect(jest.mocked(getPromData).mock.calls.at(-1)?.[1]).toEqual(expect.objectContaining({ time: 3600 }));
    page.rerender(<PromGraph datasourceValue={1} promQL='up' defaultTime={{ start: 'now/d', end: 'now/d' }} resultsOnly={{ refreshFlag: 'first' }} />);
    expect(jest.mocked(getPromData).mock.calls.at(-1)?.[1]).toEqual(expect.objectContaining({ time: 4200 }));
  } finally {
    clock.mockRestore();
    momentClock.mockRestore();
  }
});

it('keeps a range ending at now live when refreshing an instant query', () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(4200000);
  try {
    const range = { start: 'now-1h', end: 'now' };
    const page = render(<PromGraph datasourceValue={1} promQL='up' defaultTime={range} resultsOnly={{ refreshFlag: 'first' }} />);
    expect(jest.mocked(getPromData).mock.calls.at(-1)?.[1]).toEqual(expect.objectContaining({ time: 4200 }));
    clock.mockReturnValue(4215000);
    page.rerender(<PromGraph datasourceValue={1} promQL='up' defaultTime={range} resultsOnly={{ refreshFlag: 'second' }} />);
    expect(jest.mocked(getPromData).mock.calls.at(-1)?.[1]).toEqual(expect.objectContaining({ time: 4215 }));
  } finally {
    clock.mockRestore();
  }
});

it('captures unblurred edits and restores the draft, submitted expression and range without incrementing user revision', () => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} promQL='up' controlRef={controlRef} />);
  fireEvent.change(screen.getByLabelText('query draft'), { target: { value: 'rate(up[5m])' } });
  expect(controlRef.current.snapshot().query).toBe('rate(up[5m])');
  expect(controlRef.current.snapshot().submitted).toBe('up');
  const revision = controlRef.current.revision();
  const snapshot = controlRef.current.snapshot();
  act(() => controlRef.current.fill('sum(up)', { start: 'now-6h', end: 'now' }));
  expect(mockEditorSetValue).toHaveBeenCalledWith('sum(up)');
  expect(controlRef.current.revision()).toBe(revision);
  act(() => controlRef.current.restore(snapshot));
  expect(mockEditorSetValue).toHaveBeenCalledTimes(1);
  expect(controlRef.current.snapshot()).toEqual(snapshot);
});

it.each(['table', 'graph'] as const)('waits for the actual %s response and does not query an old expression during fill', async (defaultType) => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} promQL='up' defaultType={defaultType} controlRef={controlRef} />);
  await act(async () => requests[0].resolve(response('old')));
  act(() => controlRef.current.fill('sum(up)', { start: 'now-6h', end: 'now' }));
  expect(getPromData).toHaveBeenCalledTimes(1);
  let run: Promise<any>;
  act(() => {
    run = controlRef.current.run();
  });
  const settled = jest.fn();
  run!.then(settled);
  expect(settled).not.toHaveBeenCalled();
  expect((getPromData as jest.Mock).mock.calls[1][1].query).toBe('sum(up)');
  await act(async () => requests[1].resolve({ resultType: 'vector', result: [] }));
  await expect(run!).resolves.toMatchObject({ empty: true });
});

it('places vertical scrolling in the table body', async () => {
  render(<PromGraph datasourceValue={1} promQL='up' defaultType='table' />);
  await act(async () => requests[0].resolve(response('up')));
  expect(document.querySelector('[data-scroll-y="400"]')).toBeTruthy();
});

it('uses the exact request bounds for graph results and advances relative bounds on refresh', async () => {
  const controlRef: any = { current: null };
  (parseRange as jest.Mock).mockReturnValue({ start: new Date(0), end: new Date(3600000) });
  render(<PromGraph datasourceValue={1} promQL='up' defaultType='graph' controlRef={controlRef} />);
  await act(async () => requests[0].resolve(response('initial')));
  expect(JSON.parse(screen.getByTestId('graph-data').getAttribute('data-time')!)).toEqual({
    start: new Date(0).toISOString(),
    end: new Date(3600000).toISOString(),
  });

  (parseRange as jest.Mock).mockReturnValue({ start: new Date(600000), end: new Date(4200000) });
  let run: Promise<any>;
  act(() => {
    run = controlRef.current.run();
  });
  const query = (getPromData as jest.Mock).mock.calls[1][1];
  expect(query).toMatchObject({ start: 600, end: 4200 });
  // 即使网络请求返回前时间继续前进，图表也必须使用这次请求的起止时间。
  (parseRange as jest.Mock).mockReturnValue({ start: new Date(900000), end: new Date(4500000) });
  await act(async () => requests[1].resolve(response('refreshed')));
  await run!;
  expect(JSON.parse(screen.getByTestId('graph-data').getAttribute('data-time')!)).toEqual({
    start: new Date(query.start * 1000).toISOString(),
    end: new Date(query.end * 1000).toISOString(),
  });
});

it('rejects failed queries instead of reporting success', async () => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} controlRef={controlRef} />);
  let run: Promise<any>;
  act(() => {
    controlRef.current.fill('bad');
    run = controlRef.current.run();
  });
  const rejection = expect(run!).rejects.toThrow('invalid expression');
  await act(async () => requests[0].reject(new Error('invalid expression')));
  await rejection;
});

it.each(['table', 'graph'] as const)('aborts %s runs and ignores late results after source changes', async (defaultType) => {
  const controlRef: any = { current: null };
  const view = render(<PromGraph datasourceValue={1} defaultType={defaultType} controlRef={controlRef} />);
  let run: Promise<any>;
  act(() => {
    controlRef.current.fill('up');
    run = controlRef.current.run();
  });
  const rejection = expect(run!).rejects.toMatchObject({ name: 'AbortError' });
  const revision = controlRef.current.revision();
  view.rerender(<PromGraph datasourceValue={2} defaultType={defaultType} controlRef={controlRef} />);
  await rejection;
  expect(controlRef.current.revision()).toBeGreaterThan(revision);
  await act(async () => requests[requests.length - 1].resolve(response('new_result')));
  await act(async () => requests[0].resolve(response('stale_result')));
  expect(screen.queryByText(/stale_result/)).toBeNull();
  expect(screen.getByText(/new_result/)).toBeTruthy();
});

it('settles a pending run when the component unmounts', async () => {
  const controlRef: any = { current: null };
  const view = render(<PromGraph datasourceValue={1} controlRef={controlRef} />);
  let run: Promise<any>;
  act(() => {
    controlRef.current.fill('up');
    run = controlRef.current.run();
  });
  const rejection = expect(run!).rejects.toMatchObject({ name: 'AbortError' });
  view.unmount();
  await rejection;
});

it.each(['table', 'graph'] as const)('keeps previous %s results when an explicitly stopped request returns late', async (defaultType) => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} promQL='up' defaultType={defaultType} controlRef={controlRef} />);
  await act(async () => requests[0].resolve(response('previous_result')));
  const controller = new AbortController();
  let run: Promise<any>;
  act(() => {
    controlRef.current.fill('sum(up)');
    run = controlRef.current.run({ signal: controller.signal });
  });
  const rejection = expect(run!).rejects.toMatchObject({ name: 'AbortError' });
  act(() => controller.abort());
  await rejection;
  expect((getPromData as jest.Mock).mock.calls[1][2].aborted).toBe(true);
  await act(async () => requests[1].resolve(response('late_result')));
  expect(screen.queryByText(/late_result/)).toBeNull();
  expect(screen.getByText(/previous_result/)).toBeTruthy();
});

it('rejects the replaced run and resolves only the newest matching request', async () => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} controlRef={controlRef} />);
  let first: Promise<any>;
  let second: Promise<any>;
  act(() => {
    controlRef.current.fill('up');
    first = controlRef.current.run();
  });
  const rejected = expect(first!).rejects.toMatchObject({ name: 'AbortError' });
  act(() => {
    controlRef.current.fill('sum(up)');
    second = controlRef.current.run();
  });
  await rejected;
  const completed = jest.fn();
  second!.then(completed);
  await act(async () => requests[0].resolve(response('replaced')));
  expect(completed).not.toHaveBeenCalled();
  await act(async () => requests[1].resolve(response('current')));
  await expect(second!).resolves.toMatchObject({ empty: false });
});

it('invalidates a running query when the user edits an unblurred draft', async () => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} controlRef={controlRef} />);
  let run: Promise<any>;
  act(() => {
    controlRef.current.fill('up');
    run = controlRef.current.run();
  });
  const revision = controlRef.current.revision();
  const rejected = expect(run!).rejects.toMatchObject({ name: 'AbortError' });
  fireEvent.change(screen.getByLabelText('query draft'), { target: { value: 'my_draft' } });
  await rejected;
  expect(controlRef.current.revision()).toBeGreaterThan(revision);
  expect(controlRef.current.snapshot().query).toBe('my_draft');
});

it('tracks time range and query mode changes as user revisions', () => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} defaultType='graph' controlRef={controlRef} />);
  const original = controlRef.current.revision();
  fireEvent.click(screen.getByText('change range'));
  expect(controlRef.current.revision()).toBeGreaterThan(original);
  expect(controlRef.current.snapshot().range).toEqual({ start: 'now-2h', end: 'now' });
  const afterRange = controlRef.current.revision();
  fireEvent.click(screen.getByText('tab_table'));
  expect(controlRef.current.revision()).toBeGreaterThan(afterRange);
});

it('does not rerun the previous expression when the user starts typing after an AI query', async () => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} controlRef={controlRef} />);
  let run: Promise<any>;
  act(() => {
    controlRef.current.fill('up');
    run = controlRef.current.run();
  });
  await act(async () => requests[0].resolve(response('previous_result')));
  await run!;
  fireEvent.change(screen.getByLabelText('query draft'), { target: { value: 'sum(up)' } });
  expect(getPromData).toHaveBeenCalledTimes(1);
  fireEvent.blur(screen.getByLabelText('query draft'));
  expect(getPromData).toHaveBeenCalledTimes(2);
  expect((getPromData as jest.Mock).mock.calls[1][1].query).toBe('sum(up)');
});

it('clears failed query feedback when undo restores an empty draft', async () => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} controlRef={controlRef} />);
  const snapshot = controlRef.current.snapshot();
  let run: Promise<any>;
  act(() => {
    controlRef.current.fill('bad');
    run = controlRef.current.run();
  });
  const rejected = expect(run!).rejects.toThrow('invalid expression');
  await act(async () => requests[0].reject(new Error('invalid expression')));
  await rejected;
  expect(screen.getByText(/invalid expression/)).toBeTruthy();
  act(() => controlRef.current.restore(snapshot));
  expect(screen.queryByText(/invalid expression/)).toBeNull();
  expect(screen.getByLabelText('query draft')).toHaveValue('');
});

it('displays the actual instant query time, advances with new queries, and preserves explicit historical times', async () => {
  const clock = jest.spyOn(Date, 'now').mockReturnValue(new Date('2026-10-26T04:00:00Z').getTime());
  const setTimestamp = jest.fn();
  const props = { url: '/api', datasourceValue: 1, promql: 'up', loading: false, setLoading: jest.fn(), setErrorContent: jest.fn(), setTimestamp };
  try {
    const { rerender } = render(<Table {...props} refreshFlag='first' />);
    const input = screen.getByPlaceholderText('promGraphCpt:evaluation_time');
    const firstTime = Date.now() / 1000;
    expect(input).toHaveValue(moment.unix(firstTime).format('YYYY-MM-DD HH:mm:ss'));
    expect((getPromData as jest.Mock).mock.calls[0][1].time).toBe(firstTime);
    await act(async () => requests[0].resolve(response('up')));
    clock.mockReturnValue(Date.now() + 60000);
    rerender(<Table {...props} refreshFlag='second' />);
    expect((getPromData as jest.Mock).mock.calls[1][1].time).toBe(firstTime + 60);
    expect(input).toHaveValue(moment.unix(firstTime + 60).format('YYYY-MM-DD HH:mm:ss'));
    expect(setTimestamp).not.toHaveBeenCalled();
    await act(async () => requests[1].resolve(response('up')));
    const historicalTime = firstTime - 86400;
    rerender(<Table {...props} timestamp={historicalTime} refreshFlag='third' />);
    expect((getPromData as jest.Mock).mock.calls[2][1].time).toBe(historicalTime);
    expect(input).toHaveValue(moment.unix(historicalTime).format('YYYY-MM-DD HH:mm:ss'));
    await act(async () => requests[2].resolve(response('up')));
    clock.mockReturnValue(Date.now() + 60000);
    rerender(<Table {...props} timestamp={historicalTime} refreshFlag='fourth' />);
    expect((getPromData as jest.Mock).mock.calls[3][1].time).toBe(historicalTime);
    await act(async () => requests[3].resolve(response('up')));
    fireEvent.mouseUp(document.querySelector('.ant-picker-clear')!);
    expect(setTimestamp).toHaveBeenCalledWith(undefined);
    rerender(<Table {...props} refreshFlag='fourth' />);
    expect((getPromData as jest.Mock).mock.calls[4][1].time).toBe(firstTime + 120);
    expect(input).toHaveValue(moment.unix(firstTime + 120).format('YYYY-MM-DD HH:mm:ss'));
    await act(async () => requests[4].resolve(response('up')));
  } finally {
    clock.mockRestore();
  }
});

it('shows a window the assistant asked for on the graph, and undo returns to the table', async () => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} promQL='up' defaultType='table' controlRef={controlRef} />);
  await act(async () => requests[0].resolve(response('old')));
  const before = controlRef.current.snapshot();
  expect(controlRef.current.describeRun()).toMatchObject({ query_type: 'instant' });

  act(() => controlRef.current.fill('sum(up)', { start: 'now-6h', end: 'now' }));
  let run: Promise<any>;
  act(() => {
    run = controlRef.current.run();
  });
  // One request, from the view that is on screen now.
  expect(getPromData).toHaveBeenCalledTimes(2);
  expect((getPromData as jest.Mock).mock.calls[1][0]).toContain('query_range');
  await act(async () => requests[1].resolve(response('new')));
  await expect(run!).resolves.toMatchObject({ empty: false, count: 1 });
  expect(controlRef.current.describeRun()).toEqual({ unit: 'series', query_type: 'range', time_range: { start: 'now-6h', end: 'now' } });

  act(() => controlRef.current.restore(before));
  expect(controlRef.current.snapshot()).toEqual(before);
});

it.each(['table', 'graph'] as const)('reports how much the query returned, not how much the %s shows', async (view) => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} promQL='up' defaultType={view} controlRef={controlRef} />);
  await act(async () => requests[0].resolve(response('old')));
  act(() => controlRef.current.fill('many'));
  let run: Promise<any>;
  act(() => {
    run = controlRef.current.run();
  });
  const [one] = response('up').result;
  const result = Array.from({ length: 1537 }, (_item, index) => ({ ...one, metric: { __name__: `up_${index}` } }));
  await act(async () => requests[requests.length - 1].resolve({ ...response('up'), result }));
  await expect(run!).resolves.toEqual({ empty: false, count: 1537 });
});

it('counts a scalar as one result', async () => {
  const controlRef: any = { current: null };
  render(<PromGraph datasourceValue={1} promQL='up' defaultType='table' controlRef={controlRef} />);
  await act(async () => requests[0].resolve(response('old')));
  act(() => controlRef.current.fill('scalar(up)'));
  let run: Promise<any>;
  act(() => {
    run = controlRef.current.run();
  });
  await act(async () => requests[requests.length - 1].resolve({ resultType: 'scalar', result: [1, '2'] }));
  await expect(run!).resolves.toEqual({ empty: false, count: 1 });
});
