import moment from 'moment';
import type { ITarget, JsonObject } from '@/pages/dashboard/types';
import type { IVariable } from '@/pages/dashboard/Variables/types';
import { getESIndexPatterns } from '@/pages/log/IndexPatterns/services';
import { buildDashboardQueryRequest, BuildDashboardQueryRequestOptions } from '../contract';
import { resolveDashboardIndexPatterns, resolveDashboardIndexPatternsWithMeta } from './indexPatterns';

jest.mock('@/utils/constant', () => ({ DatasourceCateEnum: { prometheus: 'prometheus', elasticsearch: 'elasticsearch' } }));
jest.mock('@/utils/momentLocale', () => ({}));
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: jest.requireActual('@/components/TimeRangePicker/utils').parseRange }));
jest.mock('@/pages/dashboard/utils', () => ({ getDefaultStepByTime: () => 15 }));
jest.mock('@/pages/dashboard/globalState', () => ({}));
jest.mock('@/pages/dashboard/Variables/plugins', () => ({ getDashboardVariablePlugin: () => undefined }));
jest.mock('@/pages/log/IndexPatterns/services', () => ({ getESIndexPatterns: jest.fn() }));

const patterns = [
  { id: 11, name: 'logs-*', time_field: '@timestamp' },
  { id: 12, name: 'audit-*', time_field: '@timestamp' },
  { id: 13, name: 'events-*', time_field: 'created_at' },
  { id: 14, name: '11', time_field: 'time' },
  { id: 15, name: 'web-*,app-*', time_field: 'time' },
];
const loadPatterns = getESIndexPatterns as jest.MockedFunction<typeof getESIndexPatterns>;
const time = { start: moment.utc('2026-11-09T00:00:00Z'), end: moment.utc('2026-11-09T01:00:00Z') };
const patternRef = '${source:csv}';
const query = { index_type: 'index_pattern', index_pattern: patternRef };

function target(refId: string, query: JsonObject, id = 8, cate = 'elasticsearch'): ITarget {
  return { refId, datasource: { cate, id }, query };
}

function build(targets: ITarget[], value: IVariable['value'] = 'logs-*', options: Partial<BuildDashboardQueryRequestOptions> = {}) {
  return buildDashboardQueryRequest({
    time,
    datasourceList: [],
    targets,
    variables: [
      {
        name: 'source',
        type: 'query',
        query: { query_type: 'index_pattern' },
        datasource: { cate: 'elasticsearch' },
        definition: '',
        value,
        options: [
          { label: 'logs-*', value: 'logs-*' },
          { label: 'audit-*', value: 'audit-*' },
        ],
      },
    ],
    ...options,
  });
}

beforeEach(() => {
  loadPatterns.mockReset().mockResolvedValue(patterns);
});

it('resolves a pattern on each target datasource and shares the lookup across metrics', async () => {
  loadPatterns.mockImplementation(async (id) => (id === 8 ? patterns : [{ ...patterns[0], id: 51 }]));
  const targets = [target('A', { ...query, values: [{ func: 'count' }, { func: 'max', field: 'bytes' }] }), target('B', query, 9, 'opensearch')];
  const request = build(targets);
  const resolved = await resolveDashboardIndexPatterns(request);
  expect(resolved.queries).toMatchObject([
    { ref_id: 'A', query: { index_pattern: 11 } },
    { ref_id: 'A__value_1', query: { index_pattern: 11 } },
    { ref_id: 'B', query: { index_pattern: 51 } },
  ]);
  expect(loadPatterns.mock.calls).toEqual([[8], [9]]);
  expect(request.queries[0]).toMatchObject({ query: { index_pattern: 'logs-*' } });
  expect(targets[0].query?.index_pattern).toBe(patternRef);
});

it('preserves fixed numeric IDs, historical string IDs and direct index expressions without loading patterns', async () => {
  const request = build([
    target('A', { ...query, index_pattern: 11, index: '$removed' }),
    target('B', { ...query, index_pattern: '11' }),
    target('C', { index_type: 'index', index: patternRef, date_field: '@timestamp', index_pattern: '$removed' }),
    target('D', { index: 'old-index', date_field: '@timestamp' }),
  ]);
  expect(await resolveDashboardIndexPatterns(request)).toBe(request);
  expect(request.queries).toMatchObject([{ query: { index_pattern: 11 } }, { query: { index_pattern: 11 } }, { query: { index: 'logs-*' } }, { query: { index: 'old-index' } }]);
  expect(request.queries[0]).not.toHaveProperty('query.index');
  expect(request.queries[2]).not.toHaveProperty('query.index_pattern');
  expect(loadPatterns).not.toHaveBeenCalled();
});

it.each([
  ['11', 14],
  ['web-*,app-*', 15],
])('looks up the selected name %s as a literal saved pattern', async (name, id) => {
  const result = await resolveDashboardIndexPatterns(build([target('A', query)], name));
  expect(result.queries[0]).toMatchObject({ query: { index_type: 'index_pattern', index_pattern: id } });
});

it.each([
  ['multiple', ['logs-*', 'audit-*']],
  ['all', ['all']],
] as const)('queries %s patterns together using their shared time field', async (_mode, names) => {
  const result = await resolveDashboardIndexPatterns(build([target('A', query)], [...names]));
  expect(result.queries[0]).toMatchObject({ query: { index_type: 'index', index: 'logs-*,audit-*', date_field: '@timestamp' } });
  expect(result.queries[0]).not.toHaveProperty('query.index_pattern');
});

it('uses the repeated panel value in its own scope', async () => {
  const result = await resolveDashboardIndexPatterns(build([target('A', query)], 'logs-*', { scopedVars: { source: { value: 'audit-*' } } }));
  expect(result.queries[0]).toMatchObject({ query: { index_pattern: 12 } });
});

it('preserves separate selections when a pattern itself contains a comma', async () => {
  const result = await resolveDashboardIndexPatterns(build([target('A', query)], ['web-*,app-*', '11']));
  expect(result.queries[0]).toMatchObject({ query: { index_type: 'index', index: 'web-*,app-*,11', date_field: 'time' } });
});

it('skips empty selections and still runs unrelated queries', async () => {
  const request = build([target('A', query), target('B', { index: patternRef, date_field: '@timestamp' }), target('C', { index: 'logs-*', date_field: '@timestamp' })], []);
  expect((await resolveDashboardIndexPatterns(request)).queries).toMatchObject([{ ref_id: 'C' }]);
  expect(loadPatterns).not.toHaveBeenCalled();
});

it('identifies missing patterns and incompatible time fields', async () => {
  await expect(resolveDashboardIndexPatterns(build([target('A', query)], ['logs-*', 'missing']))).rejects.toThrow(/Query A.*not found/);
  await expect(resolveDashboardIndexPatterns(build([target('B', query)], ['logs-*', 'events-*']))).rejects.toThrow(/Query B.*same time field/);
});

const rawQuery = { ...query, values: [{ func: 'rawData' }], date_format: 'YYYY-MM-DD' };
it('shares pattern metadata across named and numeric log queries without sending it to ES', async () => {
  const request = build([target('A', rawQuery), target('B', { ...rawQuery, index_pattern: 13, date_field: 'stale' })]);
  const resolved = await resolveDashboardIndexPatternsWithMeta(request);
  expect(resolved.dateFieldsByRef).toEqual({ A: '@timestamp', B: 'created_at' });
  expect(loadPatterns).toHaveBeenCalledTimes(1);
  expect(resolved.request.queries[0]).toMatchObject({ query: { index_pattern: 11 } });
  for (const item of resolved.request.queries) expect(item).not.toHaveProperty('query.date_field');
});

it('keeps numeric pattern requests usable when optional time-field lookup fails', async () => {
  const request = build([target('A', { ...rawQuery, index_pattern: 11 }, 8, 'opensearch')]);
  loadPatterns.mockRejectedValueOnce(new Error('unavailable'));
  const resolved = await resolveDashboardIndexPatternsWithMeta(request);
  expect(loadPatterns).toHaveBeenCalledTimes(1);
  expect(resolved.request).toBe(request);
  expect(resolved.dateFieldsByRef).toEqual({});
});
it('skips numeric pattern metadata for blank formats and time series', async () => {
  const request = build([target('A', { ...rawQuery, index_pattern: 11, date_format: '  ' }), target('B', { ...rawQuery, index_pattern: 11, values: [{ func: 'count' }] })]);
  expect((await resolveDashboardIndexPatternsWithMeta(request)).request).toBe(request);
  expect(loadPatterns).not.toHaveBeenCalled();
});
