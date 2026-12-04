import type { ITarget } from '@/pages/dashboard/types';
import { isJsonObject } from '@/pages/dashboard/utils/json';
import { isElasticsearchLike } from '@/plugins/elasticsearch/queryNormalization';

import type { DashboardQueryResultType } from './types';

export function isExpressionTarget(target?: ITarget) {
  return target?.kind === 'expression' || target?.__mode__ === '__expr__';
}

type ResultTypeTarget = Pick<ITarget, 'query' | 'resultType'> & { datasource?: { cate: string } };

export function inferTargetResultType(target: ResultTypeTarget, datasourceCate = target.datasource?.cate): DashboardQueryResultType {
  const { query = {} } = target;
  const mode = String(query.mode ?? '').toLowerCase();
  const isLogMode = mode === 'raw' || mode === 'logs';
  const isES = isElasticsearchLike(datasourceCate);
  if (query.syntax === 'sql') return isLogMode ? 'logs' : 'time_series';

  const values = Array.isArray(query.values) ? query.values : [isES ? query.value : undefined];
  const functions = values.filter(isJsonObject).map((value) => value.func);
  if (functions.includes('rawData')) return 'logs';
  // Migrated DSL queries may have no syntax marker. An active aggregation still takes precedence over old SQL metadata.
  if (query.syntax === 'dsl' || (isES && functions.some((func) => typeof func === 'string' && func.length > 0))) return 'time_series';
  if (isLogMode) return 'logs';
  if (mode === 'timeseries' || mode === 'time_series') return 'time_series';
  return target.resultType ?? 'time_series';
}

export function getTargetRefId(index: number) {
  let value = index;
  let refId = '';
  do {
    refId = String.fromCharCode(65 + (value % 26)) + refId;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);
  return refId;
}
