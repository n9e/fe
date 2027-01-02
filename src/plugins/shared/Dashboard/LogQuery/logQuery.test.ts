import moment from 'moment';

import { getLabelNames, getLabelValues } from '@/plugins/loki/ExplorerNG/services';
import { getFieldNames, getFieldValues } from '@/plugins/victorialogs/ExplorerNG/services';
import { buildDashboardQueryRequest, normalizeDashboardQueryResponse } from '@/pages/dashboard/Renderer/datasource/contract';
import type { ITarget } from '@/pages/dashboard/types';
import type { IVariable } from '@/pages/dashboard/Variables/types';
import { getLogFields, getLogOptions } from './logOptions';
import { interpolateLogQuery, multiValueExample, type LogDatasource } from './logQuery';

jest.mock('@/utils/constant', () => ({
  DatasourceCateEnum: { loki: 'loki', victorialogs: 'victorialogs', prometheus: 'prometheus', elasticsearch: 'elasticsearch', doris: 'doris' },
}));
jest.mock('@/pages/dashboard/globalState', () => ({ useGlobalState: jest.fn() }));
jest.mock('@/pages/dashboard/utils', () => ({ getDefaultStepByTime: () => 30 }));
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: (range: unknown) => range }));
jest.mock('@/components/TimeRangePicker/utils', () => ({ parseRange: (range: unknown) => range }));
jest.mock('@/plugins/loki/ExplorerNG/services', () => ({ getLabelNames: jest.fn(), getLabelValues: jest.fn() }));
jest.mock('@/plugins/victorialogs/ExplorerNG/services', () => ({ getFieldNames: jest.fn(), getFieldValues: jest.fn() }));

const range = { start: moment.unix(1700000000), end: moment.unix(1700003600) };
const host: IVariable = {
  name: 'host',
  datasource: { cate: 'doris', value: 9 },
  type: 'query',
  definition: '',
  multi: true,
  allOption: true,
  value: ['host_a', 'host_b'],
  options: ['host_a', 'host_b', 'other'].map((value) => ({ label: value, value })),
  reg: '/^host_/',
};

const cases: { cate: LogDatasource; filter: string; metric: string; expanded: string }[] = [
  { cate: 'loki', filter: '{host=~"${host:regex}"}', metric: 'count_over_time({host=~"${host:regex}"}[$__interval])', expanded: '{host=~"(host_a|host_b)"}' },
  { cate: 'victorialogs', filter: 'host:in(${host:doublequote})', metric: 'host:in(${host:doublequote}) | stats count()', expanded: 'host:in("host_a","host_b")' },
];

describe.each(cases)('$cate dashboard', ({ cate, filter, metric, expanded }) => {
  const datasource = { cate, id: 12 };
  test('keeps request mode and result type consistent for imported targets', () => {
    const targets: ITarget[] = [
      { refId: 'A', resultType: 'logs', query: { query: filter, limit: 81 } },
      { refId: 'B', query: { query: metric } },
      { refId: 'C', datasource, query: { query: filter, mode: 'logs' } },
    ];
    const { queries } = buildDashboardQueryRequest({ time: range, datasourceList: [], legacyDatasource: datasource, targets, variables: [host], maxDataPoints: 120 });
    expect(queries).toMatchObject([
      { result_type: 'logs', query: { mode: 'raw', limit: 81 } },
      { result_type: 'time_series', query: { mode: 'timeSeries', step: '30s' } },
      { result_type: 'logs', query: { mode: 'raw', limit: 500 } },
    ]);
    expect(targets[0].query).not.toHaveProperty('mode');
  });
  test('skips field discovery without a time range', async () => {
    const names = cate === 'loki' ? getLabelNames : getFieldNames;
    (names as jest.Mock).mockClear();
    await expect(getLogFields(cate, 12, undefined)).resolves.toEqual([]);
    expect(names).not.toHaveBeenCalled();
  });
  test('builds both result types and removes editor-only data, even after switching modes', () => {
    const targets: ITarget[] = [
      { refId: 'A', datasource, resultType: 'time_series', query: { mode: 'raw', editMode: 'builder', builderConfig: { raw: {} }, query: filter, limit: 27 } },
      { refId: 'B', datasource, resultType: 'logs', query: { mode: 'timeSeries', editMode: 'code', query: metric, limit: 65 } },
      { refId: 'C', datasource, query: { query: '  ' } },
    ];
    const request = buildDashboardQueryRequest({ time: range, datasourceList: [], targets, variables: [host], maxDataPoints: 120 });
    expect(request.queries).toEqual([
      { kind: 'query', ref_id: 'A', datasource, result_type: 'logs', query: { mode: 'raw', query: expanded, limit: 27, ...(cate === 'loki' ? { skip_count: true } : {}) } },
      {
        kind: 'query',
        ref_id: 'B',
        datasource,
        result_type: 'time_series',
        query: { mode: 'timeSeries', query: metric.replace(filter, expanded).replace('$__interval', '30s'), step: '30s' },
      },
    ]);
    const fields = cate === 'loki' ? { line: 'error', timestamp: 1700000010, labels: { host: 'host_a' } } : { _msg: 'error', _time: '2026-12-21T00:00:00Z' };
    const { series } = normalizeDashboardQueryResponse(
      {
        results: [
          { ref_id: 'A', status: 'success', result_type: 'logs', records: [{ fields }] },
          { ref_id: 'B', status: 'success', result_type: 'time_series', series: [{ labels: { host: 'host_b' }, samples: [[1700000010, 3]] }] },
        ],
      },
      targets,
      request,
    );
    expect(series[0]).toMatchObject({ mode: 'raw', metric: cate === 'loki' ? { line: 'error', 'labels.host': 'host_a', timestamp: 1700000010 } : fields });
    expect(series[1]).toMatchObject({ mode: 'timeSeries', data: [[1700000010, 3]] });
  });
  test('keeps explicit formats for multi, filtered All, scoped overrides and custom All', () => {
    const interpolate = (overrides: Partial<IVariable>) => interpolateLogQuery(cate, filter, { variables: [{ ...host, ...overrides }] });
    expect(multiValueExample[cate]).toBe(filter);
    expect(interpolate({})).toBe(expanded);
    expect(interpolate({ value: ['__all__'] })).toBe(expanded);
    expect(interpolate({ value: ['all'], allValue: 'CUSTOM' })).toBe(filter.replace(/\$\{[^}]+\}/, 'CUSTOM'));
    expect(interpolate({ value: ['all'], options: [] })).toBeUndefined();
    expect(interpolateLogQuery(cate, filter, { variables: [host], scopedVars: { host: { value: 'host_b' } } })).toBe(cate === 'loki' ? '{host=~"host_b"}' : 'host:in("host_b")');
    expect(interpolateLogQuery(cate, '$host', { variables: [{ ...host, datasource }] })).toBe('host_a,host_b');
  });
  test('escapes query string literals and regex characters without widening matches', () => {
    const names = ['host.1', 'host+a', 'host"c', 'host\\d', '${other}', '$host', 'host\nline'];
    const query = interpolateLogQuery(cate, filter, { variables: [{ ...host, value: names }] })!;
    if (cate === 'loki') {
      const pattern = new RegExp('^' + JSON.parse(query.slice(7, -1)) + '$');
      names.forEach((name) => expect(pattern.test(name)).toBe(true));
      expect(pattern.test('hostX1')).toBe(false);
      expect(pattern.test('host.1_extra')).toBe(false);
    } else expect(JSON.parse('[' + query.slice(8, -1) + ']')).toEqual(names);
  });
  test('keeps explicit formats local to each placeholder and leaves other formats unchanged', () => {
    const bracketFilter = filter.replace('${host:regex}', '[[host:regex]]').replace('${host:doublequote}', '[[host:doublequote]]');
    const query = '$__interval ' + filter + ' ${host:csv} ' + bracketFilter + ' ${unknown:regex}';
    expect(interpolateLogQuery(cate, query, { variables: [host], range, step: 30 })).toBe('30s ' + expanded + ' host_a,host_b ' + expanded + ' ${unknown:regex}');
    expect(interpolateLogQuery(cate, filter, { variables: [host], scopedVars: { host: { value: [] } } })).toBeUndefined();
  });
  test('uses original template, field, range units and option values in linked variable queries', async () => {
    const names = cate === 'loki' ? getLabelNames : getFieldNames;
    const values = cate === 'loki' ? getLabelValues : getFieldValues;
    (names as jest.Mock).mockResolvedValue([{ field: 'service' }]);
    (values as jest.Mock).mockResolvedValue([{ value: 'app' }]);
    const params = { cate, datasource_id: 12, start: cate === 'loki' ? 1700000000000 : 1700000000, end: cate === 'loki' ? 1700003600000 : 1700003600 };
    expect(await getLogFields(cate, 12, range)).toEqual([{ value: 'service' }]);
    expect(names).toHaveBeenCalledWith(expect.objectContaining(params));
    const load = (variable: IVariable) =>
      getLogOptions(cate, {
        datasourceCate: cate,
        datasourceList: [],
        datasourceValue: 12,
        query: { range, query: 'preformatted' },
        variableContext: { variables: [variable], query: { field: 'service', query: filter } },
      });
    expect(await load(host)).toEqual(['app']);
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ ...params, query: expanded, ...(cate === 'loki' ? { label: 'service' } : { field: 'service' }) }));
    expect(await load({ ...host, value: [] })).toEqual([]);
    expect(values).toHaveBeenCalledTimes(1);
  });
  test('excludes missing fields from dynamic All while keeping an explicit custom All', async () => {
    const values = cate === 'loki' ? getLabelValues : getFieldValues;
    (values as jest.Mock).mockResolvedValueOnce([{ value: '', count: 186 }, { value: 'host_a' }, { value: 'host_b' }]);
    const options = await getLogOptions(cate, { datasourceCate: cate, datasourceList: [], datasourceValue: 12, query: { field: 'host', range } });
    expect(options).toEqual(['host_a', 'host_b']);
    const variable: IVariable = { ...host, reg: '', value: ['all'], options: options.map((value) => ({ value, label: value })) };
    expect(interpolateLogQuery(cate, filter, { variables: [variable] })).toBe(expanded);
    const allValue = cate === 'loki' ? '.+' : '*';
    expect(interpolateLogQuery(cate, filter, { variables: [{ ...variable, allValue }] })).toBe(filter.replace(/\$\{[^}]+\}/, allValue));
  });
});

test('Loki escapes each regex according to its own string delimiter', () => {
  const variables = [{ ...host, value: ['host.1', 'host+2'] }];
  const filter = '{host=~`^${host:regex}$`,other=~"[[host:regex]]"}';
  const raw = '(host\\.1|host\\+2)';
  expect(interpolateLogQuery('loki', filter, { variables })).toBe('{host=~`^' + raw + '$`,other=~' + JSON.stringify(raw) + '}');
  const template = '# ignored `\n{job="api"} |= "escaped \\" and `" |~ `[[host:regex]]`';
  expect(interpolateLogQuery('loki', template, { variables })).toBe(template.replace('[[host:regex]]', raw));
});

test('Loki raw regex values cannot close the surrounding string', () => {
  const variables = [{ ...host, value: ['a`b'] }];
  expect(interpolateLogQuery('loki', '{host=~`${host:regex}`}', { variables })).toBe('{host=~`a\\x60b`}');
});
