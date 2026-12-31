/** @jest-environment jsdom */
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import moment from 'moment';

import { createCommonStateWrapper } from '@/test/renderWithProviders';
import { dashboardTestRuntimeStore, resetDashboardTestRuntime } from '@/test/dashboardRuntime';
import { createMockQueryResponse, createMockTarget, createMockTimeSeriesResult } from '@/pages/dashboard/test/fixtures/dashboardQuery';
import type { IVariable } from '@/pages/dashboard/Variables/types';

import type { DashboardQueryResponse } from './types';
import useQuery from './useQuery';
import { fetchDashboardQuery } from './service';

jest.mock('@/App', () => {
  const React = require('react');
  return {
    CommonStateContext: React.createContext({}),
  };
});

// @/utils/constant 顶层使用 import.meta.env，jest CJS 环境无法解析，按仓库既有约定 mock
jest.mock('@/utils/constant', () => ({
  N9E_PATHNAME: 'n9e',
  DatasourceCateEnum: { prometheus: 'prometheus' },
}));

jest.mock('./service', () => ({
  fetchDashboardQuery: jest.fn(),
}));

// contract 内部依赖 mock，保证请求构造确定性
jest.mock('./queryStep', () => ({
  getDashboardQueryStep: () => 30,
}));
jest.mock('@/components/TimeRangePicker/utils', () => ({
  parseRange: (range: { start: unknown; end: unknown }) => range,
}));
jest.mock('@/components/TimeRangePicker', () => jest.requireMock('@/components/TimeRangePicker/utils'));
jest.mock('@/pages/dashboard/utils', () => ({ getDefaultStepByTime: () => 30 }));

const fetchDashboardQueryMock = fetchDashboardQuery as unknown as jest.Mock;
const { setGlobalState } = dashboardTestRuntimeStore;
type UseQueryProps = Parameters<typeof useQuery>[0];

const time = {
  start: moment('2026-07-24T00:00:00.000Z'),
  end: moment('2026-07-24T01:00:00.000Z'),
};

const baseProps: UseQueryProps = {
  time,
  inViewPort: true,
  datasourceCate: 'prometheus',
  datasourceValue: 1,
  custom: {},
  targets: [],
};

/** Creates the minimal complete textbox variable used to verify variable-chain query pausing. */
const variable = (value: string): IVariable => ({
  name: 'metric',
  value,
  definition: '',
  type: 'textbox',
  datasource: { cate: 'prometheus' },
});

const wrapper = createCommonStateWrapper({ datasourceList: [] });

const flushPromises = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};

const renderUseQuery = (props: Partial<UseQueryProps> = {}) => {
  const mergedProps = { ...baseProps, ...props } as UseQueryProps;
  return renderHook((p: UseQueryProps) => useQuery(p), { initialProps: mergedProps, wrapper });
};

beforeEach(() => {
  jest.clearAllMocks();
  resetDashboardTestRuntime();
});

describe('dashboard useQuery', () => {
  it('debounces the query and exposes normalized series', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
      const { result } = renderUseQuery({ targets: [createMockTarget()] });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
      const requestData = fetchDashboardQueryMock.mock.calls[0][0];
      expect(requestData.queries).toHaveLength(1);
      expect(requestData.queries[0].ref_id).toBe('A');
      expect(result.current.loading).toBe(false);
      expect(result.current.loaded).toBe(true);
      expect(result.current.series).toHaveLength(1);
      expect(result.current.series[0]).toMatchObject({
        refId: 'A',
        mode: 'timeSeries',
        metric: { instance: 'localhost:9090' },
      });
    } finally {
      jest.useRealTimers();
    }
  });

  it('coalesces rapid target changes into a single request', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
      const { rerender } = renderUseQuery({ targets: [createMockTarget()] });

      await act(async () => {
        jest.advanceTimersByTime(100);
        await flushPromises();
      });
      // 防抖窗口内再次变化，不应发出请求
      rerender({ ...baseProps, targets: [createMockTarget({ expr: 'up{job="b"}' })] });
      await act(async () => {
        jest.advanceTimersByTime(100);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).not.toHaveBeenCalled();

      // 窗口结束后只发出一次请求
      await act(async () => {
        jest.advanceTimersByTime(500);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('retries one panel without changing its time range or reusing its cached result', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
      const { result } = renderUseQuery({ targets: [createMockTarget()] });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        result.current.retry();
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(2);
      expect(fetchDashboardQueryMock.mock.calls[1][0]).toMatchObject(fetchDashboardQueryMock.mock.calls[0][0]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps the latest successful data visible when a refresh fails', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValueOnce(createMockQueryResponse()).mockRejectedValueOnce({ data: { code: 'NETWORK_UNAVAILABLE', message: 'network unavailable' } });
      const { result, rerender } = renderUseQuery({ targets: [createMockTarget()] });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(result.current.series).toHaveLength(1);

      rerender({
        ...baseProps,
        targets: [createMockTarget()],
        time: { ...time, refreshFlag: 'refresh-1' },
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      expect(result.current.error).toContain('network unavailable');
      expect(result.current.series).toHaveLength(1);
      expect(result.current.query).toEqual([
        expect.objectContaining({
          request: expect.objectContaining({
            url: '/api/n9e/v2/query-batch',
            method: 'POST',
          }),
          response: { error: { code: 'NETWORK_UNAVAILABLE', message: 'network unavailable' } },
        }),
      ]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('waits for a variable execution chain to settle before requesting once', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
      renderUseQuery({ targets: [createMockTarget()] });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        setGlobalState('variableExecution', { sessionId: 0, isExecuting: true, revision: 0 });
        setGlobalState('variablesWithOptions', [variable('metric-a')]);
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      await act(async () => {
        setGlobalState('variablesWithOptions', [variable('metric-b')]);
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        setGlobalState('variableExecution', { sessionId: 0, isExecuting: false, revision: 1 });
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('aborts an in-flight request when a variable execution chain starts', async () => {
    jest.useFakeTimers();
    try {
      const resolvers: Array<(value: DashboardQueryResponse) => void> = [];
      const signals: AbortSignal[] = [];
      fetchDashboardQueryMock.mockImplementation((_request, signal: AbortSignal) => {
        signals.push(signal);
        return new Promise<DashboardQueryResponse>((resolve) => {
          resolvers.push(resolve);
        });
      });
      const { result } = renderUseQuery({ targets: [createMockTarget()] });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(signals).toHaveLength(1);

      await act(async () => {
        setGlobalState('variableExecution', { sessionId: 0, isExecuting: true, revision: 0 });
      });
      expect(signals[0].aborted).toBe(true);

      await act(async () => {
        resolvers[0](createMockQueryResponse([createMockTimeSeriesResult({ series: [{ labels: { job: 'stale' }, samples: [[1, 1]] }] })]));
        await flushPromises();
      });
      expect(result.current.series).toEqual([]);

      await act(async () => {
        setGlobalState('variableExecution', { sessionId: 0, isExecuting: false, revision: 1 });
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(signals).toHaveLength(2);

      await act(async () => {
        resolvers[1](createMockQueryResponse([createMockTimeSeriesResult({ series: [{ labels: { job: 'final' }, samples: [[1, 1]] }] })]));
        await flushPromises();
      });
      expect(result.current.series[0].metric).toEqual({ job: 'final' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('surfaces ref-level errors from the response', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValue({
        results: [
          {
            ref_id: 'A',
            status: 'error',
            error: { code: 'QUERY_FAILED', message: 'boom', retryable: true },
          },
        ],
      });
      const { result } = renderUseQuery({ targets: [createMockTarget()] });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      expect(result.current.error).toContain('boom');
      expect(result.current.errorsByRef.A).toMatchObject({ code: 'QUERY_FAILED' });
      expect(result.current.series).toEqual([]);
      expect(result.current.loaded).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('captures transport errors', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockRejectedValue(new Error('network down'));
      const { result } = renderUseQuery({ targets: [createMockTarget()] });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      expect(result.current.error).toBe('network down');
      expect(result.current.series).toEqual([]);
      expect(result.current.loaded).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not fire a request without targets', async () => {
    jest.useFakeTimers();
    try {
      const { result } = renderUseQuery({ targets: [] });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      expect(fetchDashboardQueryMock).not.toHaveBeenCalled();
      expect(result.current.loaded).toBe(true);
      expect(result.current.series).toEqual([]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not send an incomplete mixed-datasource target and requests once after it becomes ready', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
      const emptyDorisTarget = {
        refId: 'B',
        kind: 'query' as const,
        datasource: { cate: 'doris', id: 2 },
        query: { queryStrategy: 'sql', query: '' },
      };
      const { result, rerender } = renderUseQuery({
        datasourceCate: 'mixed',
        datasourceValue: 'mixed',
        targets: [createMockTarget(), emptyDorisTarget],
      });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      // A 可查询时仍发送 batch；未填写 SQL 的 Doris target 不得混入请求。
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
      expect(fetchDashboardQueryMock.mock.calls[0][0].queries).toMatchObject([{ ref_id: 'A' }]);
      expect(fetchDashboardQueryMock.mock.calls[0][0].queries).toHaveLength(1);
      expect(result.current.loaded).toBe(true);

      rerender({
        ...baseProps,
        datasourceCate: 'mixed',
        datasourceValue: 'mixed',
        targets: [createMockTarget(), { ...emptyDorisTarget, query: { queryStrategy: 'sql', query: 'SELECT ts, value FROM metrics' } }],
      });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(2);
      expect(fetchDashboardQueryMock.mock.calls[1][0].queries).toMatchObject([
        { ref_id: 'A', datasource: { cate: 'prometheus', id: 1 } },
        { ref_id: 'B', datasource: { cate: 'doris', id: 2 }, query: { sql: 'SELECT ts, value FROM metrics' } },
      ]);
    } finally {
      jest.useRealTimers();
    }
  });

  it('settles an all-unready panel without issuing a batch request', async () => {
    jest.useFakeTimers();
    try {
      const { result } = renderUseQuery({
        datasourceCate: 'mixed',
        datasourceValue: 'mixed',
        targets: [
          {
            refId: 'B',
            kind: 'query',
            datasource: { cate: 'doris', id: 2 },
            query: { queryStrategy: 'sql', query: '' },
          },
        ],
      });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      expect(fetchDashboardQueryMock).not.toHaveBeenCalled();
      expect(result.current).toMatchObject({ loading: false, loaded: true, series: [], error: '' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('defers the request while the panel is out of viewport', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
      const { rerender, result } = renderUseQuery({ targets: [createMockTarget()], inViewPort: false });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).not.toHaveBeenCalled();

      rerender({ ...baseProps, targets: [createMockTarget()], inViewPort: true });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });

      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
      expect(result.current.loaded).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('does not re-request a loaded panel when it scrolls back into viewport', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
      const { rerender, result } = renderUseQuery({ targets: [createMockTarget()] });

      // 首次进入视口 → 加载成功
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
      expect(result.current.loaded).toBe(true);

      // 滚出视口
      rerender({ ...baseProps, targets: [createMockTarget()], inViewPort: false });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);

      // 滚回视口：查询参数未变化，已加载的面板不应再触发请求
      rerender({ ...baseProps, targets: [createMockTarget()], inViewPort: true });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
      expect(result.current.loaded).toBe(true);
      expect(result.current.series).toHaveLength(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('refetches when query parameters changed while panel was out of viewport', async () => {
    jest.useFakeTimers();
    try {
      fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
      const { rerender } = renderUseQuery({ targets: [createMockTarget()] });

      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);

      // 滚出视口
      rerender({ ...baseProps, targets: [createMockTarget()], inViewPort: false });

      // 视口外修改查询参数
      rerender({ ...baseProps, targets: [createMockTarget({ expr: 'up{job="b"}' })], inViewPort: false });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);

      // 滚回视口：查询参数已变化 → 应重新请求
      rerender({ ...baseProps, targets: [createMockTarget({ expr: 'up{job="b"}' })], inViewPort: true });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
  });

  it('drops stale responses that resolve out of order', async () => {
    jest.useFakeTimers();
    try {
      const resolvers: Array<(value: DashboardQueryResponse) => void> = [];
      fetchDashboardQueryMock.mockImplementation(
        () =>
          new Promise<DashboardQueryResponse>((resolve) => {
            resolvers.push(resolve);
          }),
      );

      const { rerender, result } = renderUseQuery({ targets: [createMockTarget()] });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(resolvers).toHaveLength(1);

      // 切换 targets 触发第二次请求
      rerender({ ...baseProps, targets: [createMockTarget({ expr: 'up{job="b"}' })] });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(resolvers).toHaveLength(2);

      // 第二次请求先返回 → 生效
      await act(async () => {
        resolvers[1](createMockQueryResponse([createMockTimeSeriesResult({ series: [{ labels: { job: 'b' }, samples: [[1, 1]] }] })]));
        await flushPromises();
      });
      expect(result.current.series[0].metric).toEqual({ job: 'b' });

      // 第一次请求后返回 → 应为过期响应被丢弃
      await act(async () => {
        resolvers[0](createMockQueryResponse([createMockTimeSeriesResult({ series: [{ labels: { job: 'a' }, samples: [[1, 1]] }] })]));
        await flushPromises();
      });
      expect(result.current.series[0].metric).toEqual({ job: 'b' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('ignores responses after unmount', async () => {
    jest.useFakeTimers();
    try {
      let resolveLater!: (value: DashboardQueryResponse) => void;
      fetchDashboardQueryMock.mockImplementation(
        () =>
          new Promise<DashboardQueryResponse>((resolve) => {
            resolveLater = resolve;
          }),
      );

      const { unmount } = renderUseQuery({ targets: [createMockTarget()] });
      await act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
      expect(resolveLater).toBeDefined();

      unmount();
      await act(async () => {
        resolveLater(createMockQueryResponse());
        await flushPromises();
      });
      // 卸载后不应再触发 setState，走到这里即代表无异常
      expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});

test('preserves PromQL captures and unknown references while interpolating variables and legacy suffixes', async () => {
  jest.useFakeTimers();
  try {
    fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
    setGlobalState('variablesWithOptions', [{ ...variable('prod'), name: 'cluster' }]);
    const expr = 'label_replace(up{cluster="$cluster",job="$job",instance="${instance}",region="$cluster_region"}, "exported_instance", "$2$1", "pod", "((game|gate).*)")';
    const { result } = renderUseQuery({ targets: [createMockTarget({ expr })] });
    await act(async () => {
      jest.advanceTimersByTime(600);
      await flushPromises();
    });
    expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
    expect(fetchDashboardQueryMock.mock.calls[0][0].queries).toMatchObject([{ query: { expr: expr.replace(/\$cluster/g, 'prod') } }]);
    expect(result.current.error).toBe('');
    expect(result.current.series).toHaveLength(1);
  } finally {
    jest.useRealTimers();
  }
});

test('reports invalid query references and recovers when corrected', async () => {
  jest.useFakeTimers();
  try {
    const props = { ...baseProps, targets: [createMockTarget({ refId: '1A' })] };
    const { result, rerender } = renderUseQuery(props);
    await act(async () => {
      jest.advanceTimersByTime(600);
      await flushPromises();
    });
    expect(fetchDashboardQueryMock).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({
      loaded: true,
      loading: false,
      error: 'Invalid RefID: 1A',
      requestReference: {
        request: {
          url: '/api/n9e/v2/query-batch',
          method: 'POST',
          data: expect.objectContaining({
            status: 'not_sent',
            panel_datasource: { cate: 'prometheus', id: 1 },
            targets: props.targets,
          }),
        },
      },
    });

    fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
    rerender({ ...props, targets: [createMockTarget()] });
    await act(async () => {
      jest.advanceTimersByTime(600);
      await flushPromises();
    });
    expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
    expect(result.current.error).toBe('');
    expect(result.current.requestReference).toBeUndefined();
    expect(result.current.series).toHaveLength(1);
  } finally {
    jest.useRealTimers();
  }
});

test('refreshing one panel leaves another panel idle and records inspection data', async () => {
  jest.useFakeTimers();
  try {
    fetchDashboardQueryMock.mockResolvedValue(createMockQueryResponse());
    const { result } = renderHook(
      () => ({
        first: useQuery({ ...baseProps, targets: [createMockTarget({ expr: 'up' })] }),
        second: useQuery({ ...baseProps, targets: [createMockTarget({ expr: 'other' })] }),
      }),
      { wrapper },
    );
    await act(async () => {
      jest.advanceTimersByTime(600);
      await flushPromises();
    });
    expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(2);
    fetchDashboardQueryMock.mockClear();
    await act(async () => {
      result.current.first.retry();
      jest.advanceTimersByTime(600);
      await flushPromises();
    });
    expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
    expect(fetchDashboardQueryMock.mock.calls[0][0].queries[0].query.expr).toBe('up');
    expect(result.current.first.query[0]).toMatchObject({
      request: { method: 'POST' },
      response: createMockQueryResponse(),
    });
  } finally {
    jest.useRealTimers();
  }
});

it('reformats cached raw logs on timezone changes without querying again', async () => {
  jest.useFakeTimers();
  try {
    const props: UseQueryProps = {
      ...baseProps,
      timezone: 'utc',
      targets: [
        {
          refId: 'A',
          datasource: { cate: 'elasticsearch', id: 1 },
          query: { index: 'logs-*', date_field: '@timestamp', date_format: 'YYYY-MM-DD HH:mm:ss', values: [{ func: 'rawData' }] },
        },
      ],
    };
    let resolveQuery!: (response: DashboardQueryResponse) => void;
    fetchDashboardQueryMock.mockImplementationOnce(
      () =>
        new Promise<DashboardQueryResponse>((resolve) => {
          resolveQuery = resolve;
        }),
    );
    const { result, rerender } = renderUseQuery({ ...props, timezone: 'America/New_York' });
    const flush = () =>
      act(async () => {
        jest.advanceTimersByTime(600);
        await flushPromises();
      });
    await flush();
    // 请求尚未返回时切换时区，首次显示也应使用最新选择。
    rerender(props);
    await act(async () => {
      resolveQuery({ results: [{ ref_id: 'A', status: 'success', result_type: 'logs', records: [{ fields: { '@timestamp': '2026-12-31T02:30:40Z' } }] }] });
      await flushPromises();
    });
    expect(result.current.series[0].metric['@timestamp']).toBe('2026-12-31 02:30:40');
    const revision = result.current.revision;
    rerender({ ...props, timezone: 'Asia/Shanghai' });
    expect(result.current.series[0].metric['@timestamp']).toBe('2026-12-31 10:30:40');
    expect(result.current.revision).toBe(revision + 1);
    rerender({ ...props, timezone: 'Asia/Taipei' });
    await flush();
    expect(result.current.revision).toBe(revision + 1);
    expect(fetchDashboardQueryMock).toHaveBeenCalledTimes(1);
    rerender({ ...props, targets: [] });
    rerender({ ...props, targets: [], timezone: 'Asia/Shanghai' });
    expect(result.current.series).toEqual([]);
  } finally {
    jest.useRealTimers();
  }
});
