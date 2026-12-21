import { DASHBOARD_VERSION } from '../../constants';
import type { IDashboardConfig, IPanel, JsonObject } from '../../types';

export interface LogTemplateProps {
  params: Record<string, string>;
  source: { id: number; name: string; plugin_type: string };
  labels: { total: string; trend: string; records: string };
}

interface LogQueries {
  scope: string;
  counts?: JsonObject;
  records: JsonObject;
}

function queries(cate: string, params: Record<string, string>): LogQueries | undefined {
  const { index, date_field, database, table, time_field } = params;
  if (cate === 'elasticsearch' || cate === 'opensearch') {
    // Don't allow a dashboard variable or an all-index fallback to change the topic's scope.
    if (!index?.trim() || index.trim() === '*' || !date_field?.trim() || /[$]|\[\[/.test(index + date_field)) return;
    const base = { index_type: 'index', index, date_field, filter: '', filter_language: 'kql', group_by: [] };
    return {
      scope: index,
      counts: { ...base, value: { func: 'count' } },
      records: { ...base, value: { func: 'rawData' }, limit: 50 },
    };
  }
  if (cate === 'doris' || cate === 'ck') {
    // Only single, validated identifiers may be interpolated into a SQL template.
    if (![database, table, time_field].every((value) => value && /^[A-Za-z0-9_@-]+$/.test(value))) return;
    const field = '`' + time_field + '`';
    const from = ' FROM `' + database + '`.`' + table + '` WHERE $__timeFilter(' + field + ')';
    const base = { database, table, time_field, queryStrategy: 'sql' };
    return {
      scope: database + '.' + table,
      counts: { ...base, mode: 'timeSeries', query: 'SELECT $__timeGroup(' + field + ', $__interval) AS time, count(*) AS count' + from + ' GROUP BY time ORDER BY time' },
      records: { ...base, mode: 'raw', query: 'SELECT *' + from + ' ORDER BY ' + field + ' DESC LIMIT 50' },
    };
  }
  const fields: Record<string, string[]> = {
    'aliyun-sls': ['project', 'logstore'],
    'tencent-cls': ['logset_id', 'topic_id'],
    'volc-tls': ['project_id', 'topic_id'],
    'huawei-lts': ['group_id', 'stream_id'],
    'bce-bls': ['project', 'logstore', 'logstream'],
  };
  const keys = fields[cate];
  if (!keys?.every((key) => params[key]?.trim() && !/[$]|\[\[/.test(params[key]))) return;
  const scope = keys.map((key) => params[key]).join(' / ');
  const records: JsonObject = { mode: 'raw', query: '*', limit: 50 };
  keys.forEach((key) => {
    records[key] = params[key];
  });
  return { scope, records };
}

/** Bind every panel to the resolved log storage. Kafka itself is only an ingestion source. */
export function createLogTemplate({ source, params, labels }: LogTemplateProps) {
  if (!Number.isSafeInteger(source.id) || source.id <= 0 || source.id !== Number(params.data_source_id)) return;
  const cate = source.plugin_type;
  if (cate !== params.data_source_name && !(cate === 'opensearch' && params.data_source_name === 'elasticsearch')) return;
  const binding = queries(cate, params);
  if (!binding) return;
  const panels: IPanel[] = [];
  const timeField = params.date_field || params.time_field;
  const widths: Record<string, number> = { message: 420, log: 420 };
  if (timeField) widths[timeField] = 232;
  const panel = (id: keyof typeof labels, type: IPanel['type'], query: JsonObject, x: number, y: number, w: number, h: number, custom: JsonObject) => {
    panels.push({
      id,
      name: labels[id],
      description: '',
      layout: { i: id, x, y, w, h },
      type,
      options: {},
      overrides: type === 'tableNG' ? Object.entries(widths).map(([value, width]) => ({ matcher: { id: 'byName' as const, value }, properties: { width } })) : [],
      custom,
      targets: [{ kind: 'query', refId: 'A', datasource: { id: source.id, cate }, resultType: type === 'tableNG' ? 'logs' : 'time_series', query, legend: labels[id] }],
    });
  };
  if (binding.counts) {
    panel('total', 'stat', binding.counts, 0, 0, 5, 5, { calc: 'sum', valueField: 'Value', textMode: 'value', colorMode: 'value', orientation: 'auto', colSpan: 0 });
    panel('trend', 'timeseries', binding.counts, 5, 0, 19, 5, { drawStyle: 'bars', fillOpacity: 0.6, showPoints: 'none', lineWidth: 1, barWidthFactor: 0.8 });
  }
  panel('records', 'tableNG', binding.records, 0, binding.counts ? 5 : 0, 24, binding.counts ? 8 : 12, {
    showHeader: true,
    enableRowDetail: true,
    filterable: false,
    cellOptions: { type: 'none' },
  });
  const configs: IDashboardConfig = { version: DASHBOARD_VERSION, links: [], var: [], panels, graphTooltip: 'sharedCrosshair', graphZoom: 'updateTimeRange' };
  return { name: source.name + ' · ' + binding.scope, configs };
}
