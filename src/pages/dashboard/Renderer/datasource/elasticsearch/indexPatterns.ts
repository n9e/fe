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

function usesNamedPattern(target: DashboardQueryRequest['queries'][number]): target is DatasourceQuery<JsonObject & { index_pattern: string | string[] }> {
  if (target.kind !== 'query' || !['elasticsearch', 'opensearch'].includes(target.datasource.cate)) return false;
  const query = target.query;
  if (!isJsonObject(query) || query.syntax === 'sql' || query.index_type !== 'index_pattern') return false;
  const value = query.index_pattern;
  return typeof value === 'string' || (Array.isArray(value) && value.every((name) => typeof name === 'string'));
}

/** The dashboard keeps variable references. ES expects the selected saved pattern's numeric ID. */
export async function resolveDashboardIndexPatterns(request: DashboardQueryRequest): Promise<DashboardQueryRequest> {
  const datasourceIds = new Set(request.queries.filter(usesNamedPattern).map((target) => target.datasource.id));
  if (!datasourceIds.size) return request;
  const patternsByDatasource = new Map(await Promise.all(Array.from(datasourceIds, async (id) => [id, await getESIndexPatterns(id)] as const)));
  const queries = request.queries.map((target) => {
    if (!usesNamedPattern(target)) return target;
    const { index_pattern, ...query } = target.query;
    const patterns = findIndexPatterns(index_pattern, patternsByDatasource.get(target.datasource.id) ?? []);
    if (!patterns.length) throw new Error(`Query ${target.ref_id}: index pattern "${index_pattern}" not found in datasource ${target.datasource.id}`);
    if (patterns.length === 1) return { ...target, query: { ...query, index_pattern: patterns[0].id } };
    const dateField = patterns[0].time_field;
    if (!dateField || patterns.some((pattern) => pattern.time_field !== dateField)) {
      throw new Error(`Query ${target.ref_id}: selected index patterns must use the same time field`);
    }
    return { ...target, query: { ...query, index_type: 'index', index: patterns.map((pattern) => pattern.name).join(','), date_field: dateField } };
  });
  return { ...request, queries };
}
