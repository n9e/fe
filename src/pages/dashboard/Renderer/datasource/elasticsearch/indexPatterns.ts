import { isElasticsearchLike } from '@/plugins/elasticsearch/queryNormalization';
import { getESIndexPatterns } from '@/pages/log/IndexPatterns/services';
import type { IndexPattern } from '@/pages/log/IndexPatterns/types';
import type { JsonObject } from '@/pages/dashboard/types';
import { isJsonObject } from '@/pages/dashboard/utils/json';
import type { DashboardQueryRequest, DatasourceQuery } from '../types';

type Pattern = Pick<IndexPattern, 'id' | 'name' | 'time_field'>;

export function findIndexPatterns(value: string | string[] | number | undefined, patterns: Pattern[]): Pattern[] {
  if (value == null || value === '') return [];
  const find = (key: string | number) => patterns.find((pattern) => pattern.name === key) ?? patterns.find((pattern) => String(pattern.id) === String(key));
  // A saved pattern can itself be a comma-separated ES index expression.
  const exact = !Array.isArray(value) && find(value);
  if (exact) return [exact];
  const selected: Pattern[] = [];
  for (const name of Array.isArray(value)
    ? value
    : String(value)
        .split(',')
        .map((part) => part.trim())) {
    const pattern = find(name);
    if (!pattern) return [];
    selected.push(pattern);
  }
  return selected;
}

type RequestQuery = DashboardQueryRequest['queries'][number];

function usesIndexPattern(target: RequestQuery): target is DatasourceQuery<JsonObject> {
  if (target.kind !== 'query' || !isElasticsearchLike(target.datasource.cate)) return false;
  const query = target.query;
  return isJsonObject(query) && query.syntax !== 'sql' && query.index_type === 'index_pattern';
}

function usesNamedPattern(target: RequestQuery): target is DatasourceQuery<JsonObject & { index_pattern: string | string[] }> {
  if (!usesIndexPattern(target)) return false;
  const value = target.query.index_pattern;
  return typeof value === 'string' || (Array.isArray(value) && value.every((name) => typeof name === 'string'));
}

function needsDateFormat(target: DatasourceQuery<JsonObject>) {
  return target.result_type === 'logs' && typeof target.query.date_format === 'string' && !!target.query.date_format.trim();
}

function usesIndexPatternTimeField(target: RequestQuery): target is DatasourceQuery<JsonObject & { index_pattern: number }> {
  return usesIndexPattern(target) && typeof target.query.index_pattern === 'number' && !target.query.date_field && needsDateFormat(target);
}

export async function resolveDashboardIndexPatterns(request: DashboardQueryRequest): Promise<DashboardQueryRequest> {
  return (await resolvePatterns(request, false)).request;
}

export function resolveDashboardIndexPatternsWithMeta(request: DashboardQueryRequest) {
  return resolvePatterns(request, true);
}

/** Named patterns require a lookup for the request. Numeric IDs only need optional display metadata. */
async function resolvePatterns(request: DashboardQueryRequest, withMeta: boolean) {
  const dateFieldsByRef: Record<string, string> = {};
  const required = new Set(request.queries.filter(usesNamedPattern).map((target) => target.datasource.id));
  const datasourceIds = new Set(required);
  if (withMeta) {
    for (const target of request.queries) {
      if (usesIndexPatternTimeField(target)) datasourceIds.add(target.datasource.id);
    }
  }
  if (!datasourceIds.size) return { request, dateFieldsByRef };
  const patternsByDatasource = new Map(
    await Promise.all(
      Array.from(datasourceIds, async (id) => {
        const patterns = getESIndexPatterns(id);
        return [id, await (required.has(id) ? patterns : patterns.catch(() => []))] as const;
      }),
    ),
  );
  const queries = request.queries.map((target) => {
    if (withMeta && usesIndexPatternTimeField(target)) {
      const pattern = patternsByDatasource.get(target.datasource.id)?.find((item) => item.id === target.query.index_pattern);
      if (pattern?.time_field) dateFieldsByRef[target.ref_id] = pattern.time_field;
      return target;
    }
    if (!usesNamedPattern(target)) return target;
    const { index_pattern, ...query } = target.query;
    const patterns = findIndexPatterns(index_pattern, patternsByDatasource.get(target.datasource.id) ?? []);
    if (!patterns.length) throw new Error(`Query ${target.ref_id}: index pattern "${index_pattern}" not found in datasource ${target.datasource.id}`);
    if (patterns.length === 1) {
      if (withMeta && needsDateFormat(target) && patterns[0].time_field) dateFieldsByRef[target.ref_id] = patterns[0].time_field;
      return { ...target, query: { ...query, index_pattern: patterns[0].id } };
    }
    const dateField = patterns[0].time_field;
    if (!dateField || patterns.some((pattern) => pattern.time_field !== dateField)) {
      throw new Error(`Query ${target.ref_id}: selected index patterns must use the same time field`);
    }
    return { ...target, query: { ...query, index_type: 'index', index: patterns.map((pattern) => pattern.name).join(','), date_field: dateField } };
  });
  return { request: required.size ? { ...request, queries } : request, dateFieldsByRef };
}
