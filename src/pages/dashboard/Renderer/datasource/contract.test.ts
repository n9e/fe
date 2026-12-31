import moment from 'moment';

import type { ITarget, JsonObject } from '@/pages/dashboard/types';
import type { IVariable } from '@/pages/dashboard/Variables/types';

import { buildDashboardQueryRequest, normalizeDashboardQueryResponse, validateDashboardQueryRequest } from './contract';
import dashboardDatasourceDefinitions, { DASHBOARD_DATASOURCE_CATES } from './registry';
import { getDashboardVariablePlugin } from '@/pages/dashboard/Variables/plugins';

jest.mock('@/utils/constant', () => ({
  DatasourceCateEnum: {
    ck: 'ck',
    mysql: 'mysql',
    doris: 'doris',
  },
}));

jest.mock('./queryStep', () => ({
  getDashboardQueryStep: () => 30,
}));

jest.mock('@/components/TimeRangePicker/utils', () => ({
  parseRange: (range: { start: unknown; end: unknown }) => range,
}));

jest.mock('@/pages/dashboard/Variables/utils/replaceTemplateVariables', () => ({
  __esModule: true,
  default: jest.fn((value: string) => value),
  getBuiltInVariables: () => [{ name: '__interval', value: '30s' }],
  replaceDatasourceVariables: (value: number | string) => (value === '${metrics}' ? 9 : value),
}));

jest.mock('@/pages/dashboard/Variables/plugins', () => ({
  getDashboardVariablePlugin: jest.fn(),
}));

const getDashboardVariablePluginMock = getDashboardVariablePlugin as jest.MockedFunction<typeof getDashboardVariablePlugin>;

describe('dashboard unified query contract', () => {
  afterEach(() => {
    getDashboardVariablePluginMock.mockReset();
  });

  it('accepts builtins, scoped variables and SQL macros without confusing expression RefIDs with variables', () => {
    const request = buildDashboardQueryRequest({
      time: { start: moment('2026-07-24T00:00:00.000Z'), end: moment('2026-07-24T01:00:00.000Z') },
      datasourceList: [],
      scopedVars: { host: { value: 'localhost' } },
      targets: [
        { refId: 'A', datasource: { cate: 'prometheus', id: 1 }, expr: 'rate(up{instance="$host"}[$__interval])', legend: '$unusedLegend' },
        { refId: 'B', datasource: { cate: 'mysql', id: 2 }, query: { query: 'SELECT value FROM metrics WHERE $__timeFilter(ts)' } },
        { refId: 'C', kind: 'expression', expression: '$A * 2' },
      ],
    });
    expect(request.queries.map((query) => query.ref_id)).toEqual(['A', 'B', 'C']);
  });

  it('passes unresolved nested references through to the datasource plugin', () => {
    getDashboardVariablePluginMock.mockReturnValue({
      capabilities: () => ({ multi: false, all: false }),
      transformQuery: (payload) => payload,
    });
    const query = { index: '$index', date_field: '@timestamp', filters: [{ value: '[[service]]' }] };
    const request = buildDashboardQueryRequest({
      time: { start: moment('2026-07-24T00:00:00.000Z'), end: moment('2026-07-24T01:00:00.000Z') },
      datasourceList: [],
      targets: [{ refId: 'B', datasource: { cate: 'elasticsearch', id: 1 }, query }],
    });
    expect(request.queries).toMatchObject([{ ref_id: 'B', query }]);
  });

  it('registers every dashboard datasource contract', () => {
    const expectedCates = [
      'prometheus',
      'elasticsearch',
      'opensearch',
      'iotdb',
      'tdengine',
      'ck',
      'mysql',
      'pgsql',
      'doris',
      'aliyun-sls',
      'tencent-cls',
      'volc-tls',
      'guance',
      'huawei-lts',
      'bce-bls',
      'cloudwatchlogs',
      'oracle',
      'sqlserver',
      'redshift',
      'influxdb',
      'zabbix',
      'cloudwatch',
      'gcm',
    ];
    expect([...DASHBOARD_DATASOURCE_CATES].sort()).toEqual(expectedCates.sort());
    expect(Object.keys(dashboardDatasourceDefinitions).sort()).toEqual(expectedCates.sort());
    Object.values(dashboardDatasourceDefinitions).forEach((definition) => {
      expect(definition.resultTypes).toContain('time_series');
      expect(typeof definition.isQueryReady).toBe('function');
      expect(typeof definition.serializeTarget).toBe('function');
    });
  });

  it('provides an executable mode by default and waits for required SLS fields', () => {
    const slsDefinition = dashboardDatasourceDefinitions['aliyun-sls'];
    expect(slsDefinition.defaultTarget).toMatchObject({
      query: {
        mode: 'timeSeries',
        power_sql: false,
        time_series: true,
      },
    });

    const build = (query: JsonObject) =>
      buildDashboardQueryRequest({
        time: {
          start: moment('2026-07-24T00:00:00.000Z'),
          end: moment('2026-07-24T01:00:00.000Z'),
        },
        targets: [
          {
            refId: 'A',
            kind: 'query',
            datasource: { cate: 'aliyun-sls', id: 10 },
            query,
          },
        ],
        datasourceList: [],
      });

    expect(build({ mode: 'timeSeries' }).queries).toEqual([]);
    expect(build({ mode: 'timeSeries', project: 'n9e', logstore: 'app' }).queries).toHaveLength(1);
  });

  it('serializes Elasticsearch filter language for backend KQL execution', () => {
    expect(dashboardDatasourceDefinitions.elasticsearch.defaultTarget).toMatchObject({
      query: {
        filter_language: 'lucene',
      },
    });

    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          resultType: 'logs',
          query: {
            index_type: 'index',
            index: 'application-*',
            date_field: '@timestamp',
            filter: 'status >= 500',
            syntax: 'kuery',
            values: [{ func: 'rawData' }],
          },
        },
      ],
      datasourceList: [],
    });

    expect(request.queries[0]).toMatchObject({
      kind: 'query',
      datasource: { cate: 'elasticsearch', id: 12 },
      query: {
        filter: 'status >= 500',
        filter_language: 'kql',
      },
    });
    const query = request.queries[0]?.kind === 'query' ? request.queries[0].query : {};
    expect(query).not.toHaveProperty('syntax');
    expect(query).toMatchObject({ value: { func: 'rawData' } });
    expect(query).not.toHaveProperty('values');
  });

  it('serializes Elasticsearch distinct_count metric value to v2 query-batch payload', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: {
            index_type: 'index',
            index: 'application-*',
            date_field: '@timestamp',
            values: [{ func: 'distinct_count', field: 'user_id' }],
          },
        },
      ],
      datasourceList: [],
    });

    expect(request.queries).toHaveLength(1);
    expect(request.queries[0]).toMatchObject({
      kind: 'query',
      ref_id: 'A',
      datasource: { cate: 'elasticsearch', id: 12 },
      result_type: 'time_series',
      query: {
        index: 'application-*',
        date_field: '@timestamp',
        value: { func: 'distinct_count', field: 'user_id' },
      },
    });
  });

  it.each([
    ['mysql', { query: 'SELECT ts, value FROM metrics' }],
    ['ck', { query: 'SELECT ts, value FROM metrics' }],
    ['doris', { queryStrategy: 'sql', query: 'SELECT ts, value FROM metrics' }],
  ])('serializes %s dashboard SQL editor text with the adapter-native sql key', (cate, query) => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate, id: 12 },
          query,
        },
      ],
      datasourceList: [],
    });

    const payload = request.queries[0]?.kind === 'query' ? request.queries[0].query : {};
    expect(payload).toMatchObject({ sql: 'SELECT ts, value FROM metrics' });
    expect(payload).not.toHaveProperty('query');
  });

  it('keeps the legacy Doris log-query strategy on its native query key', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'doris', id: 12 },
          resultType: 'logs',
          query: { queryStrategy: 'query', query: 'status:500' },
        },
      ],
      datasourceList: [],
    });

    const payload = request.queries[0]?.kind === 'query' ? request.queries[0].query : {};
    expect(payload).toMatchObject({ query: 'status:500' });
    expect(payload).not.toHaveProperty('sql');
  });

  it.each([
    ['iotdb', { mode: 'raw', query: 'SELECT * FROM root.metrics' }, { query: 'SELECT * FROM root.metrics' }],
    ['tdengine', { mode: 'raw', query: 'SELECT * FROM meters' }, { query: 'SELECT * FROM meters' }],
    ['influxdb', { mode: 'raw', sql: 'SELECT * FROM cpu' }, { sql: 'SELECT * FROM cpu' }],
    ['zabbix', { mode: 'raw', method: 'item.get', params: { output: 'extend' }, querytype: '0' }, { method: 'item.get', params: { output: 'extend' }, querytype: '0' }],
  ])('preserves %s adapter-native fields for its non-timeseries query path', (cate, query, expectedPayload) => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate, id: 12 },
          query,
        },
      ],
      datasourceList: [],
    });

    expect(request.queries[0]).toMatchObject({ result_type: 'logs', query: expectedPayload });
  });

  it.each(['prometheus', 'cloudwatch', 'gcm'])('%s has no backend non-timeseries query path', (cate) => {
    expect(dashboardDatasourceDefinitions[cate].resultTypes).not.toContain('logs');
  });

  it('skips every Elasticsearch value when its variable plugin is not ready', () => {
    getDashboardVariablePluginMock.mockReturnValue({
      capabilities: () => ({ multi: false, all: false }),
      transformQuery: () => undefined,
    });

    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: {
            index: 'application-*',
            date_field: '@timestamp',
            values: [{ func: 'rawData' }, { func: 'count' }],
          },
        },
      ],
      datasourceList: [],
    });

    expect(request.queries).toEqual([]);
  });

  it('expands Elasticsearch values into backend-compatible single-value queries', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: {
            index: 'application-*',
            date_field: '@timestamp',
            values: [{ func: 'count' }, { func: 'avg', field: 'duration' }, { func: 'rawData' }],
          },
        },
      ],
      datasourceList: [],
    });

    expect(request.queries).toMatchObject([
      { ref_id: 'A', result_type: 'time_series', query: { value: { func: 'count' } } },
      { ref_id: 'A__value_1', result_type: 'time_series', query: { value: { func: 'avg', field: 'duration' } } },
      { ref_id: 'A__value_2', result_type: 'logs', query: { value: { func: 'rawData' } } },
    ]);
    expect(JSON.stringify(request)).not.toContain('"values"');
  });

  it('builds Elasticsearch SQL requests for timeseries and raw data modes', () => {
    const options = {
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      datasourceList: [],
    };

    const timeseriesRequest = buildDashboardQueryRequest({
      ...options,
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: {
            syntax: 'sql',
            mode: 'timeSeries',
            sql: 'SELECT time, value FROM logs',
            keys: { valueKey: ['value'], timeKey: 'time' },
            builderConfig: { index: 'logs', date_field: '@timestamp' },
          },
        },
      ],
    });
    expect(timeseriesRequest.queries).toMatchObject([
      {
        ref_id: 'A',
        result_type: 'time_series',
        query: { syntax: 'sql', sql: 'SELECT time, value FROM logs', keys: { valueKey: 'value', timeKey: 'time' } },
      },
    ]);
    const timeseriesQuery = timeseriesRequest.queries[0]?.kind === 'query' ? timeseriesRequest.queries[0].query : {};
    expect(timeseriesQuery).not.toHaveProperty('builderConfig');

    const rawRequest = buildDashboardQueryRequest({
      ...options,
      targets: [
        {
          refId: 'B',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: { syntax: 'sql', mode: 'raw', sql: 'SELECT * FROM logs' },
        },
      ],
    });
    expect(rawRequest.queries).toMatchObject([
      {
        ref_id: 'B',
        result_type: 'logs',
        query: { sql: 'SELECT * FROM logs' },
      },
    ]);
  });

  it('strips stale SQL fields when previewing an Elasticsearch DSL target switched from SQL mode', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: {
            syntax: 'dsl',
            mode: 'raw',
            editMode: 'builder',
            sql: 'SELECT COUNT(*) AS cnt FROM "fc-insight*"',
            keys: { valueKey: 'cnt', labelKey: 'status' },
            index_type: 'index_pattern',
            index_pattern: 25,
            index: 'stale-index-*',
            filter_language: 'lucene',
            group_by: [{ cate: 'terms', field: 'http_host' }],
            values: [{ func: 'distinct_count', field: 'status.keyword' }],
          },
        },
      ],
      datasourceList: [],
    });

    expect(request.queries).toHaveLength(1);
    expect(request.queries[0]).toMatchObject({
      kind: 'query',
      ref_id: 'A',
      result_type: 'time_series',
      query: {
        index_type: 'index_pattern',
        index_pattern: 25,
        filter_language: 'lucene',
        value: { func: 'distinct_count', field: 'status.keyword' },
      },
    });
    const query = request.queries[0]?.kind === 'query' ? request.queries[0].query : {};
    expect(query).not.toHaveProperty('sql');
    expect(query).not.toHaveProperty('keys');
    expect(query).not.toHaveProperty('editMode');
    expect(query).not.toHaveProperty('mode');
    expect(query).not.toHaveProperty('index');
  });

  it('strips stale DSL fields and does not fan out values when previewing an Elasticsearch SQL target switched from DSL mode', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: {
            syntax: 'sql',
            mode: 'timeSeries',
            sql: 'SELECT time, cnt FROM logs',
            keys: { valueKey: 'cnt', timeKey: 'time' },
            index_type: 'index',
            index: 'logs-*',
            values: [{ func: 'rawData' }, { func: 'count' }],
          },
        },
      ],
      datasourceList: [],
    });

    expect(request.queries).toHaveLength(1);
    expect(request.queries[0]).toMatchObject({
      kind: 'query',
      ref_id: 'A',
      result_type: 'time_series',
      query: {
        syntax: 'sql',
        sql: 'SELECT time, cnt FROM logs',
        keys: { valueKey: 'cnt', timeKey: 'time' },
      },
    });
    const query = request.queries[0]?.kind === 'query' ? request.queries[0].query : {};
    expect(query).not.toHaveProperty('values');
    expect(query).not.toHaveProperty('value');
    expect(query).not.toHaveProperty('index');
  });

  it.each(['elasticsearch', 'opensearch'])('keeps a single-value %s rawData query on the logs path', (cate) => {
    const request = buildDashboardQueryRequest({
      time: { start: moment.utc('2026-07-24'), end: moment.utc('2026-07-25') },
      datasourceList: [],
      targets: [
        {
          refId: 'A',
          datasource: { cate, id: 12 },
          resultType: 'logs',
          query: { syntax: 'dsl', index: 'logs-*', date_field: '@timestamp', value: { func: 'rawData' } },
        },
      ],
    });
    expect(request.queries).toMatchObject([{ result_type: 'logs', query: { value: { func: 'rawData' } } }]);
  });

  it('uses the same SQL request and bar geometry with or without previous DSL settings', () => {
    const target: ITarget = {
      refId: 'A',
      datasource: { cate: 'elasticsearch', id: 12 },
      query: { syntax: 'sql', mode: 'timeSeries', sql: 'SELECT time, value FROM logs', keys: { valueKey: 'value' } },
    };
    const build = (item: ITarget) =>
      buildDashboardQueryRequest({
        time: { start: moment.utc('2026-07-24'), end: moment.utc('2026-07-25') },
        datasourceList: [],
        targets: [item],
      });
    const switched = build({ ...target, query: { ...target.query, interval: 1, interval_unit: 'hour' } });
    expect(switched).toEqual(build(target));
    const query = switched.queries[0];
    expect(query).toMatchObject({ kind: 'query', result_type: 'time_series' });
    expect(query).not.toHaveProperty('query.interval');
    const result = normalizeDashboardQueryResponse(
      {
        results: [
          {
            ref_id: 'A',
            status: 'success',
            result_type: 'time_series',
            series: [
              {
                samples: [
                  [60, 1],
                  [120, 2],
                ],
              },
            ],
          },
        ],
      },
      [target],
      switched,
    );
    expect(result.series[0]).toMatchObject({ mode: 'timeSeries', bucketInterval: undefined });
  });

  it('normalizes Elasticsearch and OpenSearch interval values for query-batch v2', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: {
            index: 'application-*',
            date_field: '@timestamp',
            interval: 5,
            interval_unit: 'min',
            values: [{ func: 'count' }],
          },
        },
        {
          refId: 'B',
          kind: 'query',
          datasource: { cate: 'opensearch', id: 13 },
          query: {
            index: 'application-*',
            date_field: '@timestamp',
            interval: 2,
            interval_unit: 'hour',
            values: [{ func: 'count' }],
          },
        },
      ],
      datasourceList: [],
    });

    expect(request.queries).toMatchObject([
      { ref_id: 'A', query: { interval: 300 } },
      { ref_id: 'B', query: { interval: 7200 } },
    ]);
    expect(JSON.stringify(request)).not.toContain('"interval_unit"');
  });

  it('sends a Guance time-series interval in seconds only when selected', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        { refId: 'A', kind: 'query', datasource: { cate: 'guance', id: 12 }, query: { query: 'L("access")::*:(count(*))', mode: 'timeSeries', interval: '5m' } },
        { refId: 'B', kind: 'query', datasource: { cate: 'guance', id: 12 }, query: { query: 'L("access")::*:(*)', mode: 'raw', interval: '10s' } },
      ],
      datasourceList: [],
    });

    expect(request.queries).toMatchObject([
      { ref_id: 'A', query: { query: 'L("access")::*:(count(*))', interval: 300 } },
      { ref_id: 'B', result_type: 'logs', query: { query: 'L("access")::*:(*)' } },
    ]);
    expect(request.queries[1]).not.toHaveProperty('query.interval');
    expect(request.queries[0]).not.toHaveProperty('query.index');
  });

  it('propagates the V2 Elasticsearch interval to normalized time-series results', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: { index: 'application-*', date_field: '@timestamp', interval: 5, interval_unit: 'min', values: [{ func: 'count' }] },
        },
      ],
      datasourceList: [],
    });
    const normalized = normalizeDashboardQueryResponse(
      {
        results: [{ ref_id: 'A', status: 'success', result_type: 'time_series', series: [{ labels: {}, samples: [[1, 1]] }] }],
      },
      [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'elasticsearch', id: 12 },
          query: { index: 'application-*', date_field: '@timestamp', interval: 5, interval_unit: 'min', values: [{ func: 'count' }] },
        },
      ],
      request,
    );

    expect(normalized.series[0]).toMatchObject({ bucketInterval: 300 });
  });

  it('silently skips targets that do not meet legacy datasource query prerequisites', () => {
    const build = (cate: string, query: JsonObject) =>
      buildDashboardQueryRequest({
        time: {
          start: moment('2026-07-24T00:00:00.000Z'),
          end: moment('2026-07-24T01:00:00.000Z'),
        },
        targets: [
          {
            refId: 'A',
            kind: 'query',
            datasource: { cate, id: 1 },
            query,
          },
        ],
        datasourceList: [],
      });

    expect(build('elasticsearch', { index: 'application-*' }).queries).toEqual([]);
    expect(build('elasticsearch', { index_type: 'index_pattern' }).queries).toEqual([]);
    expect(build('elasticsearch', { index: 'application-*', date_field: '@timestamp' }).queries).toHaveLength(1);
    expect(build('mysql', { query: '   ' }).queries).toEqual([]);
    expect(build('mysql', { query: 'SELECT 1' }).queries).toHaveLength(1);
    expect(build('cloudwatchlogs', { region: 'us-east-1', log_group_names: 'app' }).queries).toEqual([]);
    expect(build('cloudwatchlogs', { region: 'us-east-1', log_group_names: 'app', query_string: 'fields @message' }).queries).toHaveLength(1);
  });

  it('serializes every datasource keys field as a string for query-batch v2', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'mysql', id: 1 },
          query: {
            query: 'SELECT 1',
            keys: {
              valueKey: ['value', 'count'],
              labelKey: ['host', 'region'],
              timeKey: 'time',
            },
          },
        },
        {
          refId: 'B',
          kind: 'query',
          datasource: { cate: 'tdengine', id: 2 },
          query: {
            query: 'SELECT 1',
            keys: {
              metricKey: ['value', 'count'],
              labelKey: ['host'],
              timeFormat: '2006-01-02T15:04:05',
            },
          },
        },
      ],
      datasourceList: [],
    });

    const firstQuery = request.queries[0]?.kind === 'query' ? request.queries[0].query : {};
    const secondQuery = request.queries[1]?.kind === 'query' ? request.queries[1].query : {};
    expect(firstQuery).toMatchObject({
      keys: {
        valueKey: 'value count',
        labelKey: 'host region',
        timeKey: 'time',
      },
    });
    expect(secondQuery).toMatchObject({
      keys: {
        metricKey: 'value count',
        labelKey: 'host',
        timeFormat: '2006-01-02T15:04:05',
      },
    });
  });

  it('builds a mixed datasource request with only backend execution fields', () => {
    const targets: ITarget[] = [
      {
        refId: 'A',
        kind: 'query',
        datasource: { cate: 'prometheus', id: '${metrics}' },
        expr: 'rate(http_requests_total[5m])',
        timezone: 'Asia/Shanghai',
        request_id: 'legacy-request',
        query: {
          interval_ms: 30000,
          max_data_points: 500,
        },
      } as ITarget,
      {
        refId: 'B',
        kind: 'query',
        datasource: { cate: 'elasticsearch', id: 12 },
        resultType: 'logs',
        query: {
          index: 'application-*',
          date_field: '@timestamp',
          values: [{ func: 'rawData' }],
        },
      },
      {
        refId: 'C',
        kind: 'expression',
        expression: '$A / 100',
      },
    ];

    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      variables: [{ name: 'metrics', type: 'constant', value: 9, definition: '', datasource: { cate: 'prometheus' } }],
      targets,
      datasourceList: [],
      panelWidth: 800,
      maxDataPoints: 500,
    });

    expect(request).toEqual({
      from: 1784851200,
      to: 1784854800,
      queries: [
        {
          kind: 'query',
          ref_id: 'A',
          datasource: { cate: 'prometheus', id: 9 },
          result_type: 'time_series',
          query: {
            expr: 'rate(http_requests_total[5m])',
            instant: false,
            step: 30,
          },
        },
        {
          kind: 'query',
          ref_id: 'B',
          datasource: { cate: 'elasticsearch', id: 12 },
          result_type: 'logs',
          query: {
            index: 'application-*',
            date_field: '@timestamp',
            filter_language: 'lucene',
            interval: 60,
            value: { func: 'rawData' },
          },
        },
        {
          kind: 'expression',
          ref_id: 'C',
          expression: '$A / 100',
        },
      ],
    });
    expect(JSON.stringify(request)).not.toMatch(/timezone|max_data_points|interval_ms|request_id/);
  });

  it('does not build a query for a new panel before PromQL is entered', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'prometheus', id: 1 },
          expr: '   ',
        },
      ],
      datasourceList: [],
    });

    expect(request.queries).toEqual([]);
  });

  it('keeps ready mixed-datasource queries when an expression depends on an unready target', () => {
    const request = buildDashboardQueryRequest({
      time: {
        start: moment('2026-07-24T00:00:00.000Z'),
        end: moment('2026-07-24T01:00:00.000Z'),
      },
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'prometheus', id: 1 },
          expr: 'up',
        },
        {
          refId: 'B',
          kind: 'query',
          datasource: { cate: 'doris', id: 2 },
          query: { queryStrategy: 'sql', query: '  ' },
        },
        { refId: 'C', kind: 'expression', expression: '$B * 100' },
        { refId: 'D', kind: 'expression', expression: '$C + 1' },
      ],
      datasourceList: [],
    });

    // B 为空时，C、D 都无法在服务端执行；但 A 仍应正常请求，不能因表达式
    // 的悬空依赖让整个 batch 被本地校验阻塞。
    expect(request.queries).toMatchObject([{ kind: 'query', ref_id: 'A', datasource: { cate: 'prometheus', id: 1 } }]);
    expect(request.queries).toHaveLength(1);
  });

  it('falls back to the legacy panel datasource and skips unresolved defaults', () => {
    const options = {
      time: { start: moment('2026-07-24T00:00:00.000Z'), end: moment('2026-07-24T01:00:00.000Z') },
      datasourceList: [],
      targets: [
        { refId: 'A', kind: 'query', expr: 'up' },
        { refId: 'B', kind: 'query', datasource: { cate: 'prometheus', id: 2 }, expr: 'up' },
      ],
    } as Parameters<typeof buildDashboardQueryRequest>[0];

    expect(buildDashboardQueryRequest({ ...options, legacyDatasource: { cate: 'prometheus', id: 1 } }).queries).toMatchObject([
      { ref_id: 'A', datasource: { cate: 'prometheus', id: 1 } },
      { ref_id: 'B', datasource: { cate: 'prometheus', id: 2 } },
    ]);
    expect(buildDashboardQueryRequest(options).queries).toMatchObject([{ ref_id: 'B', datasource: { cate: 'prometheus', id: 2 } }]);
  });

  it('uses queryOptionsTime and interpolates nested query values without request-only fields', () => {
    const replaceTemplateVariables = require('@/pages/dashboard/Variables/utils/replaceTemplateVariables').default as jest.Mock;
    const queryOptionsTime = { start: moment('2026-07-24T02:00:00.000Z'), end: moment('2026-07-24T03:00:00.000Z') };
    const scopedVars = { host: { value: 'api-1', text: 'api-1' } };
    const request = buildDashboardQueryRequest({
      time: { start: moment('2026-07-24T00:00:00.000Z'), end: moment('2026-07-24T01:00:00.000Z') },
      queryOptionsTime,
      scopedVars,
      datasourceList: [],
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'mysql', id: 1 },
          query: { query: 'select ${host}', nested: { label: '${host}', timezone: 'UTC', request_id: 'old' }, values: ['${host}'], max_data_points: 1 },
        },
      ],
    });

    expect(request).toMatchObject({ from: 1784858400, to: 1784862000, queries: [{ query: { sql: 'select ${host}', nested: { label: '${host}' }, values: ['${host}'] } }] });
    expect(JSON.stringify(request)).not.toMatch(/timezone|max_data_points|request_id/);
    expect(replaceTemplateVariables).toHaveBeenCalledWith('select ${host}', expect.objectContaining({ range: queryOptionsTime, scopedVars }));
  });

  it('enables Doris SQL LIKE formats throughout panel query interpolation', () => {
    const replaceTemplateVariables = require('@/pages/dashboard/Variables/utils/replaceTemplateVariables').default as jest.Mock;
    replaceTemplateVariables.mockClear();

    const orExpression = '${servers:sql_like_or:description}';
    const andExpression = '${servers:sql_like_and:logs.description}';
    const variables: IVariable[] = [
      {
        name: 'servers',
        type: 'custom',
        definition: 'web-01,db-02',
        datasource: { cate: 'custom' },
        multi: true,
        value: ['web-01'],
      },
    ];

    buildDashboardQueryRequest({
      time: { start: moment('2026-07-24T00:00:00.000Z'), end: moment('2026-07-24T01:00:00.000Z') },
      datasourceList: [],
      variables,
      targets: [
        {
          refId: 'A',
          kind: 'query',
          datasource: { cate: 'doris', id: 1 },
          query: { query: `SELECT description FROM logs WHERE ${orExpression}`, nested: { filter: andExpression } },
        },
      ],
    });

    expect(replaceTemplateVariables).toHaveBeenCalledWith(`SELECT description FROM logs WHERE ${orExpression}`, expect.objectContaining({ enableDorisSqlLike: true, variables }));
    expect(replaceTemplateVariables).toHaveBeenCalledWith(andExpression, expect.objectContaining({ enableDorisSqlLike: true, variables }));
  });

  it('serializes instant Prometheus queries', () => {
    expect(
      buildDashboardQueryRequest({
        time: { start: moment('2026-07-24T00:00:00.000Z'), end: moment('2026-07-24T01:00:00.000Z') },
        datasourceList: [],
        targets: [{ refId: 'A', kind: 'query', datasource: { cate: 'prometheus', id: 1 }, expr: 'up', instant: true }],
      }).queries[0],
    ).toMatchObject({ query: { expr: 'up', instant: true } });
  });

  it('normalizes timeseries, logs and ref-level failures with stable ids', () => {
    const targets: ITarget[] = [
      { refId: 'A', kind: 'query', datasource: { cate: 'prometheus', id: 1 } },
      { refId: 'B', kind: 'query', datasource: { cate: 'elasticsearch', id: 2 }, resultType: 'logs' },
      { refId: 'C', kind: 'expression', expression: '$A * 2' },
    ];
    const response = {
      results: [
        {
          ref_id: 'A',
          status: 'success' as const,
          result_type: 'time_series' as const,
          series: [
            {
              labels: { host: 'web-01' },
              samples: [
                [1, 1],
                [2, null],
              ] as Array<[number, number | null]>,
            },
          ],
        },
        {
          ref_id: 'B',
          status: 'success' as const,
          result_type: 'logs' as const,
          records: [
            {
              fields: { level: 'error', trace_id: 'trace-1' },
            },
          ],
        },
        {
          ref_id: 'C',
          status: 'skipped' as const,
          error: {
            code: 'DEPENDENCY_FAILED',
            message: 'A failed',
            retryable: false,
            dependency_ref_ids: ['A'],
          },
        },
      ],
    };

    const first = normalizeDashboardQueryResponse(response, targets);
    const second = normalizeDashboardQueryResponse(response, targets);

    expect(first.series).toHaveLength(2);
    expect(first.series[0]).toMatchObject({
      refId: 'A',
      metric: { host: 'web-01' },
      data: [
        [1, 1],
        [2, null],
      ],
    });
    expect(first.series[1]).toMatchObject({
      refId: 'B',
      mode: 'raw',
      metric: { level: 'error', trace_id: 'trace-1' },
    });
    expect(first.series.map((item) => item.id)).toEqual(second.series.map((item) => item.id));
    expect(first.errorsByRef.C).toMatchObject({
      code: 'DEPENDENCY_FAILED',
      dependency_ref_ids: ['A'],
    });
  });

  it('only completes missing Prometheus step points and preserves non-Prometheus sparse timestamps', () => {
    const targets: ITarget[] = [
      { refId: 'A', kind: 'query', datasource: { cate: 'prometheus', id: 1 } },
      { refId: 'B', kind: 'query', datasource: { cate: 'doris', id: 2 } },
    ];
    const request = {
      from: 100,
      to: 130,
      queries: [
        {
          kind: 'query' as const,
          ref_id: 'A',
          datasource: { cate: 'prometheus', id: 1 },
          result_type: 'time_series' as const,
          query: { expr: 'up', step: 15 },
        },
        {
          kind: 'query' as const,
          ref_id: 'B',
          datasource: { cate: 'doris', id: 2 },
          result_type: 'time_series' as const,
          query: { sql: 'SELECT 1' },
        },
      ],
    };
    const response = {
      results: [
        {
          ref_id: 'A',
          status: 'success' as const,
          result_type: 'time_series' as const,
          series: [
            {
              labels: {},
              samples: [
                [100, 1],
                [130, 3],
              ] as Array<[number, number | null]>,
            },
          ],
        },
        {
          ref_id: 'B',
          status: 'success' as const,
          result_type: 'time_series' as const,
          series: [
            {
              labels: {},
              samples: [
                [100, 10],
                [130, 30],
              ] as Array<[number, number | null]>,
            },
          ],
        },
      ],
    };

    const normalized = normalizeDashboardQueryResponse(response, targets, request);

    expect(normalized.series[0].data).toEqual([
      [100, 1],
      [115, null],
      [130, 3],
    ]);
    expect(normalized.series[1].data).toEqual([
      [100, 10],
      [130, 30],
    ]);
  });

  it('does not complete Prometheus step points when span nulls is enabled', () => {
    const targets: ITarget[] = [{ refId: 'A', kind: 'query', datasource: { cate: 'prometheus', id: 1 } }];
    const request = {
      from: 100,
      to: 130,
      queries: [
        {
          kind: 'query' as const,
          ref_id: 'A',
          datasource: { cate: 'prometheus', id: 1 },
          result_type: 'time_series' as const,
          query: { expr: 'up', step: 15 },
        },
      ],
    };
    const response = {
      results: [
        {
          ref_id: 'A',
          status: 'success' as const,
          result_type: 'time_series' as const,
          series: [
            {
              labels: {},
              samples: [
                [100, 1],
                [130, 3],
              ] as Array<[number, number | null]>,
            },
          ],
        },
      ],
    };

    const normalized = normalizeDashboardQueryResponse(response, targets, request, { spanNulls: true });

    expect(normalized.series[0].data).toEqual([
      [100, 1],
      [130, 3],
    ]);
  });

  it('inherits Prometheus alignment category and step from a Prometheus-only expression', () => {
    const targets: ITarget[] = [
      { refId: 'A', kind: 'query', datasource: { cate: 'prometheus', id: 1 } },
      { refId: 'B', kind: 'expression', expression: '$A * 2' },
    ];
    const request = {
      from: 100,
      to: 130,
      queries: [
        {
          kind: 'query' as const,
          ref_id: 'A',
          datasource: { cate: 'prometheus', id: 1 },
          result_type: 'time_series' as const,
          query: { expr: 'up', step: 15 },
        },
        { kind: 'expression' as const, ref_id: 'B', expression: '$A * 2' },
      ],
    };
    const normalized = normalizeDashboardQueryResponse(
      {
        results: [
          {
            ref_id: 'B',
            status: 'success' as const,
            result_type: 'time_series' as const,
            series: [
              {
                labels: {},
                samples: [
                  [100, 2],
                  [130, 6],
                ] as Array<[number, number | null]>,
              },
            ],
          },
        ],
      },
      targets,
      request,
    );

    expect(normalized.series[0]).toMatchObject({
      datasourceCate: 'prometheus',
      data: [
        [100, 2],
        [115, null],
        [130, 6],
      ],
    });
  });

  it('does not assign Prometheus semantics to an expression with non-Prometheus dependencies', () => {
    const targets: ITarget[] = [
      { refId: 'A', kind: 'query', datasource: { cate: 'prometheus', id: 1 } },
      { refId: 'B', kind: 'query', datasource: { cate: 'doris', id: 2 } },
      { refId: 'C', kind: 'expression', expression: '$A + $B' },
    ];
    const request = {
      from: 100,
      to: 130,
      queries: [
        {
          kind: 'query' as const,
          ref_id: 'A',
          datasource: { cate: 'prometheus', id: 1 },
          result_type: 'time_series' as const,
          query: { expr: 'up', step: 15 },
        },
        {
          kind: 'query' as const,
          ref_id: 'B',
          datasource: { cate: 'doris', id: 2 },
          result_type: 'time_series' as const,
          query: { sql: 'select value' },
        },
        { kind: 'expression' as const, ref_id: 'C', expression: '$A + $B' },
      ],
    };
    const normalized = normalizeDashboardQueryResponse(
      {
        results: [
          {
            ref_id: 'C',
            status: 'success' as const,
            result_type: 'time_series' as const,
            series: [
              {
                labels: {},
                samples: [
                  [100, 3],
                  [130, 9],
                ] as Array<[number, number | null]>,
              },
            ],
          },
        ],
      },
      targets,
      request,
    );

    expect(normalized.series[0]).toMatchObject({
      datasourceCate: undefined,
      data: [
        [100, 3],
        [130, 9],
      ],
    });
  });

  it('does not fall back to the expression target datasource when its dependencies are not all Prometheus', () => {
    const targets: ITarget[] = [
      { refId: 'A', kind: 'query', datasource: { cate: 'prometheus', id: 1 } },
      { refId: 'B', kind: 'query', datasource: { cate: 'doris', id: 2 } },
      // 手工编辑面板 JSON 时才可能出现：表达式 target 自带 datasource。
      { refId: 'C', kind: 'expression', expression: '$A + $B', datasource: { cate: 'prometheus', id: 1 } },
    ];
    const request = {
      from: 100,
      to: 130,
      queries: [
        {
          kind: 'query' as const,
          ref_id: 'A',
          datasource: { cate: 'prometheus', id: 1 },
          result_type: 'time_series' as const,
          query: { expr: 'up', step: 15 },
        },
        {
          kind: 'query' as const,
          ref_id: 'B',
          datasource: { cate: 'doris', id: 2 },
          result_type: 'time_series' as const,
          query: { sql: 'select value' },
        },
        { kind: 'expression' as const, ref_id: 'C', expression: '$A + $B' },
      ],
    };
    const normalized = normalizeDashboardQueryResponse(
      {
        results: [
          {
            ref_id: 'C',
            status: 'success' as const,
            result_type: 'time_series' as const,
            series: [
              {
                labels: {},
                samples: [
                  [100, 3],
                  [130, 9],
                ] as Array<[number, number | null]>,
              },
            ],
          },
        ],
      },
      targets,
      request,
    );

    expect(normalized.series[0]).toMatchObject({
      datasourceCate: undefined,
      data: [
        [100, 3],
        [130, 9],
      ],
    });
  });

  it('associates expanded Elasticsearch value queries with their original target', () => {
    const target: ITarget = {
      refId: 'A',
      kind: 'query',
      datasource: { cate: 'elasticsearch', id: 2 },
      query: { values: [{ func: 'count' }, { func: 'avg', field: 'duration' }] },
    };
    const normalized = normalizeDashboardQueryResponse(
      {
        results: [
          {
            ref_id: 'A__value_1',
            status: 'success',
            result_type: 'time_series',
            series: [{ labels: { field: 'duration' }, samples: [[1, 42]] }],
          },
        ],
      },
      [target],
    );

    expect(normalized.series[0]).toMatchObject({
      refId: 'A__value_1',
      target,
      metric: { field: 'duration' },
    });
  });

  it('prefers an exact target RefID over an Elasticsearch value-query prefix match', () => {
    const parentTarget: ITarget = {
      refId: 'A',
      kind: 'query',
      datasource: { cate: 'elasticsearch', id: 2 },
    };
    const exactTarget: ITarget = {
      refId: 'A__value_1',
      kind: 'query',
      datasource: { cate: 'prometheus', id: 1 },
    };
    const normalized = normalizeDashboardQueryResponse(
      {
        results: [
          {
            ref_id: 'A__value_1',
            status: 'success',
            result_type: 'time_series',
            series: [{ labels: {}, samples: [[1, 42]] }],
          },
        ],
      },
      [parentTarget, exactTarget],
    );

    expect(normalized.series[0].target).toBe(exactTarget);
  });

  it('treats an empty result as a successful empty dataset', () => {
    const normalized = normalizeDashboardQueryResponse(
      {
        results: [
          {
            ref_id: 'A',
            status: 'success',
            result_type: 'time_series',
            series: [],
          },
        ],
      },
      [{ refId: 'A', kind: 'query', datasource: { cate: 'prometheus', id: 1 } }],
    );

    expect(normalized).toEqual({
      series: [],
      errorsByRef: {},
    });
  });

  it('uses the current query mode instead of a stale saved result type', () => {
    expect(
      buildDashboardQueryRequest({
        time: {
          start: moment('2026-07-24T00:00:00.000Z'),
          end: moment('2026-07-24T01:00:00.000Z'),
        },
        targets: [
          {
            refId: 'A',
            kind: 'query',
            datasource: { cate: 'aliyun-sls', id: 2 },
            resultType: 'time_series',
            query: {
              mode: 'raw',
              project: 'sls-api-testing',
              logstore: 'demo_nginx_access_log',
            },
          },
        ],
        datasourceList: [],
      }).queries[0],
    ).toMatchObject({
      ref_id: 'A',
      result_type: 'logs',
    });
  });

  it('validates time ranges and expression dependencies before the request', () => {
    expect(() => validateDashboardQueryRequest({ from: 1, to: 0, queries: [] })).toThrow('earlier');
    expect(() =>
      validateDashboardQueryRequest({
        from: 0,
        to: 1,
        queries: [
          { kind: 'query', ref_id: 'A', datasource: { cate: 'elasticsearch', id: 1 }, result_type: 'logs', query: {} },
          { kind: 'expression', ref_id: 'B', expression: '$missing + $A' },
        ],
      }),
    ).toThrow('not found');
    expect(() =>
      validateDashboardQueryRequest({
        from: 0,
        to: 1,
        queries: [
          { kind: 'query', ref_id: 'A', datasource: { cate: 'elasticsearch', id: 1 }, result_type: 'logs', query: {} },
          { kind: 'expression', ref_id: 'B', expression: '$A' },
        ],
      }),
    ).toThrow('log query');
    expect(() =>
      validateDashboardQueryRequest({
        from: 0,
        to: 1,
        queries: [
          { kind: 'expression', ref_id: 'A', expression: '$B' },
          { kind: 'expression', ref_id: 'B', expression: '$A' },
        ],
      }),
    ).toThrow('cycle');
  });
});

describe('ES raw log dates', () => {
  const raw = '2026-12-31T02:30:40.000Z';
  const date_format = ' YYYY-MM-DD HH:mm:ss.SSS ';
  const target: ITarget = { refId: 'A', datasource: { cate: 'elasticsearch', id: 1 }, query: { date_field: '@timestamp', date_format } };
  const logs = (values: unknown[]) => ({
    results: [
      { ref_id: 'A', status: 'success' as const, result_type: 'logs' as const, records: values.map((value) => ({ fields: { '@timestamp': value, nested: { time: raw } } })) },
    ],
  });

  it.each(['elasticsearch', 'opensearch'])('formats %s dates without changing source records or log IDs', (cate) => {
    const targets = [{ ...target, datasource: { cate, id: 1 } }];
    const invalid = ['not-a-date', '2026-02-30T12:00:00Z', '', ' ', null, undefined, NaN, Infinity, false];
    const response = logs([raw, '2026-12-31T10:30:40+08:00', '2026-12-31 02:30:40', 1798684240000, '1798684240000', ...invalid]);
    const normalize = (timezone: string) => normalizeDashboardQueryResponse(response, targets, undefined, { timezone }).series;
    const utc = normalize('utc');
    const local = normalize('Asia/Shanghai');
    expect(utc.map((s) => s.metric['@timestamp'])).toEqual([...Array(5).fill('2026-12-31 02:30:40.000'), ...invalid]);
    expect(local.map((s) => s.metric['@timestamp'])).toEqual([...Array(5).fill('2026-12-31 10:30:40.000'), ...invalid]);
    expect(local.map((s) => s.id)).toEqual(utc.map((s) => s.id));
    expect(response.results[0].records[0].fields['@timestamp']).toBe(raw);
  });

  it('uses the resolved index pattern field and ignores stale fields, SQL and non-ES queries', () => {
    const response = logs([raw]);
    const pattern = { ...target, query: { ...target.query, index_type: 'index_pattern' } };
    const options = { timezone: 'utc', dateFieldsByRef: { A: 'nested.time' } };
    expect(normalizeDashboardQueryResponse(response, [pattern], undefined, options).series[0].metric).toEqual({ '@timestamp': raw, 'nested.time': '2026-12-31 02:30:40.000' });
    for (const item of [
      pattern,
      { ...target, query: { ...target.query, syntax: 'sql' } },
      { ...target, datasource: { cate: 'mysql', id: 1 } },
      { ...target, query: { ...target.query, date_format: ' ' } },
    ]) {
      expect(normalizeDashboardQueryResponse(response, [item]).series[0].metric).toEqual({ '@timestamp': raw, 'nested.time': raw });
    }
  });
});
