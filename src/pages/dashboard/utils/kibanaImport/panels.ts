import type { IPanel, ITarget, ITransformation, JsonObject } from '@/pages/dashboard/types';
import type { IVariable } from '@/pages/dashboard/Variables/types';
import { defaultCustomValuesMap } from '@/pages/dashboard/Renderer/registry/defaults';
import { parseRange } from '@/components/TimeRangePicker/utils';

import { combineFilters, KibanaPanelError, readFilters, readQuery, readSourceFilters, searchSource, seriesFilterWithControls } from './filters';
import type { FilterClause } from './filters';
import { directViewId, embedded, fields, list, panelTitle, record, text } from './parse';
import type { Fields, KibanaPanel, KibanaView, SavedObject } from './parse';
import { buildAggregationSQL, PREVIOUS_HOUR_COUNT_COLUMN } from './sql';
import type { ControlBinding, Group, Interval, Metric as SQLMetric } from './sql';
import { kibanaValueFormat, tsvbValueFormat } from './valueFormats';
import type { MetricValueFormat } from './valueFormats';

export interface IndexBinding {
  index: string;
  timeField: string;
}

export type IssueReason =
  | KibanaPanelError['reason']
  | 'missingObject'
  | 'feature'
  | 'layout'
  | 'invalidPanel'
  | 'controlVariables'
  | 'controlIndex'
  | 'controlTimeRange'
  | 'controlFilter'
  | 'controlUnused'
  | 'indexOptions'
  | 'secondaryMetric'
  | 'groupedTopN'
  | 'otherBucket';
export interface KibanaIssue {
  panel: string;
  reason: IssueReason;
  detail: string;
  action: 'degraded' | 'dropped' | 'converted';
}

interface Options {
  datasourceReference: string;
  indexReferences: ReadonlyMap<string, string>;
  controls?: ReadonlyMap<string, ControlBinding[]>;
  datasourceId?: number;
  bindings: ReadonlyMap<string, IndexBinding>;
  views: ReadonlyMap<string, KibanaView>;
  getDashboardFilters: () => FilterClause[];
  warn: (reason: IssueReason, detail: string) => void;
}

interface Metric extends SQLMetric {
  label: string;
  valueFormat?: MetricValueFormat;
  previousHourLabel?: string;
}

interface ConvertedTarget extends ITarget {
  valueFormat?: MetricValueFormat;
  groupLegend?: string;
}

interface PanelContent {
  type: IPanel['type'];
  targets: ConvertedTarget[];
  overrides?: IPanel['overrides'];
  custom?: JsonObject;
  transformationsNG?: ITransformation[];
  options?: IPanel['options'];
  queryOptionsTime?: IPanel['queryOptionsTime'];
}

const RANKING_BAR_HEIGHT = 24;

const METRICS: Record<string, string> = {
  count: 'count',
  sum: 'sum',
  average: 'avg',
  avg: 'avg',
  min: 'min',
  max: 'max',
  cardinality: 'distinct_count',
  unique_count: 'distinct_count',
};

function safeField(value: unknown): string {
  const field = text(value);
  if (!/^[\w@.-]+$/.test(field) || field.split('.').some((name) => ['__proto__', 'constructor', 'prototype'].includes(name))) {
    throw new KibanaPanelError('dimension', field || 'field');
  }
  return field;
}

function metricOf(operation: unknown, field: unknown, label: unknown): Metric {
  if (typeof operation !== 'string' || !Object.prototype.hasOwnProperty.call(METRICS, operation)) throw new KibanaPanelError('metric', String(operation ?? ''));
  const func = METRICS[operation];
  return { func, ...(func === 'count' ? {} : { field: safeField(field) }), label: text(label) || func };
}

function viewReference(object: SavedObject, names: string[], fallback = ''): string {
  const refs = object.references.filter(({ type }) => type === 'index-pattern');
  const exact = names.map((name) => refs.find((ref) => ref.name === name)?.id).find(Boolean);
  if (exact) return exact;
  if (fallback) return fallback;
  const ids = [...new Set(refs.map(({ id }) => id))];
  if (ids.length === 1) return ids[0];
  throw new KibanaPanelError('missingView', names[0] || text(object.attributes.title));
}

function bindingFor(id: string, options: Options, usedFields: string[], filter: string): IndexBinding {
  const view = options.views.get(id);
  if (!view) throw new KibanaPanelError('missingView', id);
  const binding = options.bindings.get(id);
  if (!options.datasourceId || !binding?.index.trim() || !binding?.timeField.trim()) throw new KibanaPanelError('missingBinding', view.name);
  const indices = binding.index.split(',').map((part) => part.trim());
  if (indices.some((part) => !/^[a-z0-9_.*+?:-]+$/.test(part))) throw new KibanaPanelError('missingBinding', view.name);
  const timeField = safeField(binding.timeField.trim());
  for (const runtimeField of view.runtimeFields) {
    if (usedFields.includes(runtimeField) || filter.includes(runtimeField)) throw new KibanaPanelError('runtimeField', runtimeField);
  }
  return { index: indices.join(','), timeField };
}

export function convertInputControls(panel: KibanaPanel, options: Options, reserved: ReadonlySet<string>) {
  if (panel.object?.type !== 'visualization') return;
  let vis: Fields;
  try {
    vis = embedded(panel.object.attributes.visState);
  } catch {
    return;
  }
  if (vis.type !== 'input_control_vis') return;
  const params = fields(vis.params);
  const controls = list(params.controls).map(fields);
  if (!controls.length || params.updateFiltersOnChange === false || params.pinFilters === true) throw new KibanaPanelError('panelType', 'input control settings');
  const used = new Set(reserved);
  const definitions = controls.map((control) => {
    const settings = fields(control.options);
    if (
      control.type !== 'list' ||
      control.parent ||
      control.value ||
      control.selectedOptions ||
      settings.type !== 'terms' ||
      settings.multiselect !== true ||
      settings.dynamicOptions === true
    ) {
      throw new KibanaPanelError('panelType', 'input control settings');
    }
    const field = safeField(control.fieldName);
    const viewId = viewReference(panel.object!, [text(control.indexPatternRefName)].filter(Boolean), text(control.indexPattern));
    const binding = bindingFor(viewId, options, [field], '');
    const { size = 10, order = 'desc' } = settings;
    if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 1 || size > 500 || (order !== 'asc' && order !== 'desc')) {
      throw new KibanaPanelError('dimension', 'input control terms');
    }

    const base = 'kibana_' + field.replace(/[^a-zA-Z0-9_]/g, '_');
    let name = base;
    let suffix = 2;
    while (used.has(name)) name = base + '_' + suffix++;
    used.add(name);
    const variable = {
      type: 'query',
      name,
      label: text(control.label) || field,
      datasource: { cate: 'elasticsearch', value: options.datasourceReference },
      definition: JSON.stringify({ find: 'terms', field, size, orderBy: 'doc_count', order }),
      config: { index: binding.index, date_field: binding.timeField },
      multi: true,
      allOption: true,
      allValue: 'NULL',
    } satisfies IVariable;
    return { variable, viewId, field };
  });
  return { definitions, followsTimeRange: params.useTimeFilter !== false };
}

function metricValueFormat(metric: Metric, viewId: string, options: Options): MetricValueFormat | undefined {
  if (metric.valueFormat) return metric.valueFormat;
  if (metric.isTimestamp) return { unit: 'datetimeMilliseconds', dateFormat: 'YYYY-MM-DD HH:mm:ss.SSS' };
  if (!metric.field || metric.func === 'distinct_count') return;
  return kibanaValueFormat(options.views.get(viewId)?.fieldFormats?.[metric.field], (detail) => options.warn('feature', detail));
}

function makeTarget(
  options: Options,
  viewId: string,
  clauses: FilterClause[],
  metrics: Metric[],
  groups: Group[],
  mode: 'range' | 'series' | 'logs' | 'table',
  interval?: Interval,
  limit?: number,
): ConvertedTarget {
  const sourceFilters = [...options.getDashboardFilters(), ...clauses];
  const filter = combineFilters(sourceFilters);
  if (/\$(?:\w|\{)|\[\[/.test(filter.filter)) throw new KibanaPanelError('filter', 'template variable');
  const binding = bindingFor(viewId, options, [...metrics.flatMap(({ field }) => (field ? [field] : [])), ...groups.map(({ field }) => field)], filter.filter);
  const index = options.indexReferences.get(viewId) ?? binding.index;
  const controls = options.controls?.get(viewId) ?? [];
  const previousHourLabel = metrics[0]?.previousHourLabel;
  const labelKeys = previousHourLabel ? [PREVIOUS_HOUR_COUNT_COLUMN] : groups.map(({ field }) => field);
  const seriesFilter = mode === 'series' && controls.length ? seriesFilterWithControls(sourceFilters, controls) : undefined;
  if (controls.length && (mode === 'logs' || (mode === 'series' && !seriesFilter))) options.warn('controlFilter', '');
  const query: JsonObject =
    mode === 'range' || mode === 'table'
      ? {
          syntax: 'sql',
          editMode: 'code',
          mode: mode === 'table' ? 'raw' : 'timeSeries',
          sql: buildAggregationSQL({ index, timeField: binding.timeField, filters: sourceFilters, controls, metrics, groups, interval, previousHourCount: !!previousHourLabel }),
          keys: { valueKey: metrics.map((_, i) => `_metric_${i}`), ...(labelKeys.length ? { labelKey: labelKeys } : {}) },
        }
      : {
          index_type: 'index',
          index,
          date_field: binding.timeField,
          ...(seriesFilter ?? filter),
          values: mode === 'logs' ? [{ func: 'rawData' }] : metrics.map(({ func, field }) => ({ func, ...(field ? { field } : {}) })),
          ...(groups.length ? { group_by: groups.map((group) => ({ ...group })) } : {}),
          ...interval,
          ...(limit ? { limit } : {}),
        };
  const target: ConvertedTarget = {
    refId: 'A',
    kind: 'query',
    valueFormat: (mode === 'range' || mode === 'series') && metrics.length === 1 ? metricValueFormat(metrics[0], viewId, options) : undefined,
    resultType: mode === 'logs' || mode === 'table' ? 'logs' : 'time_series',
    query,
  };
  if (metrics.length === 1) {
    const [metric] = metrics;
    if (!groups.length) {
      target.legend = previousHourLabel ? `${metric.label} · ${previousHourLabel} {{${PREVIOUS_HOUR_COUNT_COLUMN}}}` : metric.label;
    } else if (mode !== 'table' && groups.every(({ field }) => /^[\w.]+$/.test(field))) {
      target.legend = metric.label;
      target.groupLegend = groups.map(({ field }) => `{{${field}}}`).join(' · ');
    }
  }
  return target;
}

function withRefs(targets: ConvertedTarget[]): ConvertedTarget[] {
  return targets.map((target, position) => ({ ...target, refId: position < 26 ? String.fromCharCode(65 + position) : `Q${position + 1}` }));
}

function optionalTarget(targets: ConvertedTarget[], options: Options, build: () => ConvertedTarget) {
  try {
    targets.push(build());
  } catch (error) {
    if (!(error instanceof KibanaPanelError)) throw error;
    options.warn(error.reason, error.detail);
  }
}

function parseInterval(value: unknown, warn: Options['warn']): Interval | undefined {
  const interval = text(value);
  if (!interval || interval === 'auto') return;
  const match = /^(>=)?([1-9]\d*)(s|m|h)$/.exec(interval);
  if (!match || !Number.isSafeInteger(Number(match[2]))) throw new KibanaPanelError('dimension', interval);
  if (match[1]) warn('feature', `interval ${interval} → ${match[2]}${match[3]}`);
  return { interval: Number(match[2]), interval_unit: match[3] === 's' ? 'second' : match[3] === 'm' ? 'min' : 'hour' };
}

function terms(field: unknown, size: unknown, order: unknown, orderBy: Group['order_by'], maxSize = 100): Group {
  const limit = size === undefined ? 10 : size;
  if (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || limit > maxSize) {
    throw new KibanaPanelError('dimension', `terms size ${String(limit)}`);
  }
  return { cate: 'terms', field: safeField(field), size: limit, order: order === 'asc' ? 'asc' : 'desc', order_by: orderBy };
}

function lensTerms(column: Fields, columns: Fields, warn: Options['warn']): Group {
  const params = fields(column.params);
  const order = fields(params.orderBy);
  if (order.type === 'column' && fields(columns[text(order.columnId)]).operationType !== 'count') {
    throw new KibanaPanelError('dimension', 'terms order');
  }
  if (order.type && order.type !== 'column' && order.type !== 'alphabetical') throw new KibanaPanelError('dimension', 'terms order');
  if (params.otherBucket === true) warn('otherBucket', text(params.otherBucketLabel));
  if (params.missingBucket === true) warn('feature', 'Missing bucket');
  return terms(column.sourceField, params.size, params.orderDirection, order.type === 'alphabetical' ? '_key' : '_count');
}

function lensTimeShift(column: Fields) {
  return column.timeShift ?? fields(column.params).timeShift;
}

function lensMetric(column: Fields, options: Options, supportedShift?: '1d' | '1h'): Metric {
  const metric = metricOf(column.operationType, column.sourceField, column.label);
  const params = fields(column.params);
  const shift = lensTimeShift(column);
  if (shift && shift !== supportedShift) throw new KibanaPanelError('timeShift', metric.label);
  return {
    ...metric,
    valueFormat: kibanaValueFormat(params.format, (detail) => options.warn('feature', detail)),
  };
}

function histogramInterval(column: Fields, options: Options, viewId: string): Interval | undefined {
  const view = options.views.get(viewId);
  if (view?.timeField && view.timeField !== text(column.sourceField)) throw new KibanaPanelError('dimension', text(column.sourceField));
  const params = fields(column.params);
  return parseInterval(params.interval, options.warn);
}

function organize(fields: string[], labels: Record<string, string> = {}): ITransformation[] {
  return fields.length ? [{ id: 'organize', options: { fields, renameByName: labels } }] : [];
}

function rangeTable(options: Options, viewId: string, clauses: FilterClause[], groups: Group[], metrics: Metric[], positions?: string[], interval?: Interval): PanelContent {
  const names = metrics.map((_, i) => `_metric_${i}`);
  if (groups.length > 1 || (interval && groups.length)) options.warn('groupedTopN', groups.map(({ field, size }) => `${field} (${size})`).join(' / '));
  return {
    type: 'tableNG',
    targets: [makeTarget(options, viewId, clauses, metrics, groups, 'table', interval)],
    transformationsNG: organize(positions ?? [...groups.map(({ field }) => field), ...names], Object.fromEntries(metrics.map(({ label }, i) => [names[i], label]))),
    overrides: metrics.flatMap((metric) => {
      const standardOptions = metricValueFormat(metric, viewId, options);
      return standardOptions ? [{ matcher: { id: 'byName', value: metric.label }, properties: { standardOptions } }] : [];
    }),
  };
}

function rankingOptions(groups: Group[], count: number) {
  if (count !== 1 || groups.length !== 1) return;
  const [group] = groups;
  const sortOrder = group.order_by === '_key' ? 'none' : group.order === 'asc' ? 'asc' : 'desc';
  return { orientation: 'horizontal', sortOrder };
}

function convertLens(object: SavedObject, options: Options, panelTime: unknown): PanelContent {
  const attrs = object.attributes;
  const state = embedded(attrs.state);
  const visualizationType = text(attrs.visualizationType);
  const vis = fields(state.visualization);
  const datasourceStates = fields(state.datasourceStates);
  const layers = fields(fields(datasourceStates.formBased ?? datasourceStates.indexpattern).layers);
  const clauses = [...readQuery(state.query), ...readFilters(state.filters)];
  const targets: ConvertedTarget[] = [];
  const viewForLayer = (layerId: string) => viewReference(object, [`indexpattern-datasource-layer-${layerId}`], text(fields(layers[layerId]).indexPatternId));

  if (visualizationType === 'lnsMetric' || visualizationType === 'lnsDatatable') {
    const layerId = text(vis.layerId);
    const viewId = viewForLayer(layerId);
    const columns = fields(fields(layers[layerId]).columns);
    if (visualizationType === 'lnsMetric') {
      const primaryId = text(vis.metricAccessor);
      const primary = fields(columns[primaryId]);
      const secondaryId = text(vis.secondaryMetricAccessor);
      const hasSecondary = Boolean(secondaryId && secondaryId !== primaryId);
      const { from, to } = fields(panelTime);
      const yesterday = !hasSecondary && lensTimeShift(primary) === '1d' && from === 'now/d' && to === 'now/d';
      const primaryMetric = lensMetric(primary, options, yesterday ? '1d' : undefined);
      const primaryFilters = readQuery(primary.filter);
      const statTarget = (metric: Metric, filters = primaryFilters) => makeTarget(options, viewId, [...clauses, ...filters], [metric], [], 'range');

      if (hasSecondary) {
        optionalTarget(targets, options, () => {
          const secondary = fields(columns[secondaryId]);
          const filters = readQuery(secondary.filter);
          const previousHour =
            primaryMetric.func === 'count' &&
            secondary.operationType === 'count' &&
            lensTimeShift(secondary) === '1h' &&
            JSON.stringify(filters) === JSON.stringify(primaryFilters);
          const metric = lensMetric(secondary, options, previousHour ? '1h' : undefined);
          if (previousHour) {
            const { unit = 'none', decimals = 0 } = metric.valueFormat ?? {};
            if (unit !== 'none' || decimals !== 0) throw new KibanaPanelError('timeShift', metric.label);
            // Use the Stat name for the comparison so the current count is the only large value.
            return statTarget({ ...primaryMetric, previousHourLabel: metric.label });
          }
          const query = statTarget(metric, filters);
          options.warn('secondaryMetric', metric.label);
          return { ...query, hide: true };
        });
      }
      if (!targets.length || targets[0].hide) targets.unshift(statTarget(primaryMetric));
      if (vis.trendlineLayerId) options.warn('feature', 'metric trendline');
      return { type: 'stat', targets, ...(yesterday ? { queryOptionsTime: { start: 'now-1d/d', end: 'now-1d/d' } } : {}) };
    }

    const columnIds = list(vis.columns)
      .map((column) => text(fields(column).columnId))
      .filter(Boolean);
    const visible = columnIds.map((id) => fields(columns[id]));
    const bucketOrder = list(fields(layers[layerId]).columnOrder).map(text);
    const bucketIds = (bucketOrder.length ? bucketOrder : columnIds).filter((id) => columnIds.includes(id));
    const bucketColumns = bucketIds.map((id) => fields(columns[id])).filter(({ operationType }) => operationType === 'terms' || operationType === 'date_histogram');
    const dates = bucketColumns.filter(({ operationType }) => operationType === 'date_histogram');
    if (dates.length > 1 || (dates.length === 1 && bucketColumns[0] !== dates[0])) throw new KibanaPanelError('dimension', 'date histogram table order');
    const groupColumns = bucketColumns.filter(({ operationType }) => operationType === 'terms');
    if (groupColumns.length > 2) throw new KibanaPanelError('dimension', 'more than two dimensions');
    const groups = groupColumns.map((column) => lensTerms(column, columns, options.warn));
    const metricColumns = visible.filter(({ operationType }) => operationType !== 'terms' && operationType !== 'date_histogram');
    const date = dates[0];
    const timeLabel = date && (text(date.label) || options.bindings.get(viewId)?.timeField || '@timestamp');
    const interval = date ? histogramInterval(date, options, viewId) ?? {} : undefined;
    if (date && fields(date.params).includeEmptyRows !== false) options.warn('feature', 'empty date buckets');
    if (metricColumns.some(({ filter }) => readQuery(filter).length)) throw new KibanaPanelError('filter', 'table metric filter');
    const metrics = metricColumns.map((column) => lensMetric(column, options));
    if (!metrics.length) throw new KibanaPanelError('metric', 'table');
    const result = rangeTable(
      options,
      viewId,
      clauses,
      groups,
      metrics,
      visible.map((col) =>
        col.operationType === 'date_histogram' ? '_time' : col.operationType === 'terms' ? safeField(col.sourceField) : `_metric_${metricColumns.indexOf(col)}`,
      ),
      interval,
    );
    const organizeOptions = result.transformationsNG?.[0]?.options;
    if (organizeOptions) {
      organizeOptions.renameByName = {
        ...fields(organizeOptions.renameByName),
        ...Object.fromEntries(groupColumns.map(({ sourceField, label }) => [safeField(sourceField), text(label) || safeField(sourceField)])),
        ...(timeLabel ? { _time: timeLabel } : {}),
      } as JsonObject;
    }
    if (timeLabel) result.overrides?.push({ matcher: { id: 'byName', value: timeLabel }, properties: { standardOptions: { unit: 'datetimeMilliseconds' } } });
    return result;
  }

  if (visualizationType !== 'lnsXY' && visualizationType !== 'lnsPie') throw new KibanaPanelError('panelType', visualizationType || 'lens');
  const visualLayers = list(vis.layers).map(fields);
  const isPie = visualizationType === 'lnsPie';
  const seriesModes = new Set<boolean>();
  const styles = new Set<string>();
  let firstGroups: Group[] = [];

  for (const layer of visualLayers) {
    if (layer.layerType && layer.layerType !== 'data') {
      options.warn('feature', text(layer.layerType));
      continue;
    }
    try {
      const layerId = text(layer.layerId);
      const viewId = viewForLayer(layerId);
      const columns = fields(fields(layers[layerId]).columns);
      const x = fields(columns[text(layer.xAccessor)]);
      const hasTime = x.operationType === 'date_histogram';
      const groupIds = isPie
        ? [...list(layer.primaryGroups), ...list(layer.secondaryGroups)].filter((id) => typeof id === 'string')
        : [!hasTime && layer.xAccessor ? layer.xAccessor : null, layer.splitAccessor].filter((id) => typeof id === 'string');
      if (groupIds.length > (isPie ? 1 : 2)) throw new KibanaPanelError('dimension', 'nested chart groups');
      const groups = groupIds.map((id) => {
        const dimension = fields(columns[text(id)]);
        if (dimension.operationType !== 'terms') throw new KibanaPanelError('dimension', text(dimension.operationType));
        return lensTerms(dimension, columns, options.warn);
      });
      const interval = hasTime ? histogramInterval(x, options, viewId) : undefined;
      if (seriesModes.size && !seriesModes.has(hasTime)) throw new KibanaPanelError('dimension', 'mixed range and time series');
      const accessors = list(isPie ? layer.metrics : layer.accessors);
      const count = targets.length;
      for (const id of accessors) {
        const column = fields(columns[text(id)]);
        optionalTarget(targets, options, () =>
          makeTarget(options, viewId, [...clauses, ...readQuery(column.filter)], [lensMetric(column, options)], groups, hasTime ? 'series' : 'range', interval),
        );
      }
      if (targets.length > count) {
        if (count === 0) firstGroups = groups;
        seriesModes.add(hasTime);
        styles.add(text(layer.seriesType));
      }
    } catch (error) {
      if (!(error instanceof KibanaPanelError)) throw error;
      options.warn(error.reason, error.detail);
    }
  }
  if (isPie) return { type: 'pie', targets, custom: { donut: vis.shape === 'donut' } };
  if (seriesModes.has(true)) {
    if (styles.size > 1) options.warn('feature', 'mixed series styles');
    return { type: 'timeseries', targets, custom: styles.size === 1 && [...styles][0].startsWith('bar') ? { drawStyle: 'bars' } : {} };
  }
  const ranking = styles.size === 1 && styles.has('bar_horizontal') ? rankingOptions(firstGroups, targets.length) : undefined;
  return ranking ? { type: 'barGauge', targets, custom: ranking } : { type: 'barchart', targets };
}

function convertTSVB(object: SavedObject, params: Fields, options: Options): PanelContent {
  const legacyIndex = text(params.index_pattern);
  const viewId =
    legacyIndex && params.use_kibana_indexes !== true && !params.index_pattern_ref_name
      ? directViewId(legacyIndex, text(params.time_field))
      : viewReference(object, [text(params.index_pattern_ref_name), 'metrics_0_index_pattern'].filter(Boolean));
  const panelType = text(params.type);
  if (!['timeseries', 'metric', 'gauge', 'top_n'].includes(panelType)) throw new KibanaPanelError('panelType', `TSVB ${panelType}`);
  const hasTime = panelType === 'timeseries';
  if (!hasTime && params.time_range_mode !== 'entire_time_range') throw new KibanaPanelError('timeRange', 'TSVB last bucket');
  const tsInterval = text(params.interval);
  const interval: Interval | undefined = hasTime ? (tsInterval === '1d' ? { interval: 24, interval_unit: 'hour' } : parseInterval(tsInterval, options.warn)) : undefined;
  if (hasTime && tsInterval === '1d') options.warn('feature', 'calendar day → fixed 24h');
  const clauses = readQuery(params.filter);
  const targets: ConvertedTarget[] = [];
  const allSeries = list(params.series).map(fields);
  // Kibana gauges display the first series regardless of its hidden flag.
  const displayed = panelType === 'gauge' ? allSeries.slice(0, 1) : (panelType === 'metric' ? allSeries.slice(0, 2) : allSeries).filter(({ hidden }) => !hidden);
  for (const series of displayed) {
    optionalTarget(targets, options, () => {
      if (series.override_index_pattern) throw new KibanaPanelError('missingView', 'TSVB series index');
      if (series.offset_time) throw new KibanaPanelError('timeShift', text(series.label) || text(series.offset_time));
      const metrics = list(series.metrics).map(fields);
      if (metrics.length !== 1) throw new KibanaPanelError('metric', 'TSVB pipeline');
      const [first] = metrics;
      const metric = metricOf(first.type, first.field, series.label);
      if (series.split_mode && series.split_mode !== 'terms' && series.split_mode !== 'everything') throw new KibanaPanelError('dimension', text(series.split_mode));
      const groups =
        series.split_mode === 'terms'
          ? [terms(series.terms_field, series.terms_size ? Number(series.terms_size) : undefined, series.terms_direction, series.terms_order_by === '_key' ? '_key' : '_count')]
          : [];
      if (series.terms_order_by && series.terms_order_by !== '_count' && series.terms_order_by !== '_key' && series.terms_order_by !== metrics[0].id) {
        throw new KibanaPanelError('dimension', 'TSVB terms order');
      }
      if (series.terms_order_by === metrics[0].id && metric.func !== 'count') throw new KibanaPanelError('dimension', 'TSVB terms metric order');
      const valueFormat = tsvbValueFormat(series.formatter, series.value_template, (detail) => options.warn('feature', detail));
      if (hasTime && groups.some(({ order_by }) => order_by !== '_key')) options.warn('feature', 'terms order in time series');
      return makeTarget(options, viewId, [...clauses, ...readQuery(series.filter)], [{ ...metric, valueFormat }], groups, hasTime ? 'series' : 'range', interval);
    });
  }
  const type = hasTime ? 'timeseries' : panelType === 'gauge' ? 'gauge' : panelType === 'top_n' ? 'barGauge' : 'stat';
  const styles = new Set(displayed.map(({ chart_type }) => chart_type));
  if (hasTime && styles.size > 1) options.warn('feature', 'TSVB mixed line/bar styles');
  const gaugeMax = Number(params.gauge_max);
  let gaugeOptions: IPanel['options'] | undefined;
  if (panelType === 'gauge') {
    const colorRules = list(params.gauge_color_rules).map(fields);
    const seriesColor = text(displayed[0]?.color);
    const [base, ...steps] = colorRules;
    const validColor = (value: unknown): value is string => /^#([0-9a-f]{3}|[0-9a-f]{6})$|^rgba?\([\d.,\s]+\)$/i.test(text(value));
    const standardOptions = { decimals: 0, ...(Number.isFinite(gaugeMax) && gaugeMax > 0 ? { min: 0, max: gaugeMax } : {}) };
    gaugeOptions = { standardOptions };
    if (
      base?.operator === 'lt' &&
      typeof base.value === 'number' &&
      validColor(base.gauge) &&
      steps.every(({ operator, value, gauge }) => operator === 'gte' && typeof value === 'number' && validColor(gauge))
    ) {
      const thresholds: NonNullable<IPanel['options']['thresholds']>['steps'] = [{ value: null, color: base.gauge, type: 'base' }];
      const sorted = steps.map(({ value, gauge }) => ({ value: Number(value), color: text(gauge) })).sort((a, b) => a.value - b.value);
      const next = sorted[0]?.value ?? Infinity;
      if (base.value < next && validColor(seriesColor)) thresholds.push({ value: base.value, color: seriesColor });
      thresholds.push(...sorted);
      gaugeOptions.thresholds = { mode: 'absolute', steps: thresholds };
    } else if (colorRules.length) options.warn('feature', 'TSVB gauge color rules');
  }
  return { type, targets, options: gaugeOptions, custom: hasTime && styles.size === 1 && styles.has('bar') ? { drawStyle: 'bars', fillOpacity: 1 } : undefined };
}

function convertVisualization(object: SavedObject, options: Options): PanelContent {
  const attrs = object.attributes;
  const vis = embedded(attrs.visState);
  const params = fields(vis.params);
  const kind = text(vis.type);
  if (kind === 'markdown') {
    if (typeof params.markdown !== 'string') throw new KibanaPanelError('panelType', 'Markdown');
    return { type: 'text', targets: [], custom: { content: params.markdown.replace(/</g, '&lt;').replace(/!\[/g, '['), mode: 'markdown' } };
  }
  if (kind === 'metrics') return convertTSVB(object, params, options);
  if (!['metric', 'gauge', 'table', 'pie', 'histogram', 'line', 'area', 'horizontal_bar'].includes(kind)) throw new KibanaPanelError('panelType', kind || 'visualization');
  if (attrs.savedSearchRefName) throw new KibanaPanelError('query', 'linked saved search');
  const source = searchSource(attrs);
  const viewId = viewReference(object, [text(source.indexRefName)].filter(Boolean), text(source.index));
  const clauses = readSourceFilters(source);
  const aggs = list(vis.aggs)
    .map(fields)
    .filter(({ enabled }) => enabled !== false);
  const metricAggs = aggs.filter(({ schema }) => schema === 'metric');
  const metrics = metricAggs.map((agg): Metric => {
    const params = fields(agg.params);
    if (params.precision_threshold != null) throw new KibanaPanelError('metric', 'cardinality precision');
    if (agg.type === 'count' && params.field != null) throw new KibanaPanelError('metric', 'field value count');
    const metric = metricOf(agg.type, params.field, params.customLabel);
    const dateField = options.views.get(viewId)?.timeField;
    if (kind === 'table' && dateField && metric.field === dateField) return { ...metric, isTimestamp: true };
    const valueFormat = kibanaValueFormat(params.format ?? fields(vis.params).format, (detail) => options.warn('feature', detail));
    return { ...metric, valueFormat };
  });
  if (!metrics.length) throw new KibanaPanelError('metric', kind);
  const dimensions = aggs.filter(({ schema }) => schema !== 'metric');
  const time = dimensions.find(({ type }) => type === 'date_histogram');
  const filterGroup = dimensions.find(({ type }) => type === 'filters');

  if (filterGroup) {
    if (dimensions.length !== 1 || metrics.length !== 1 || (kind !== 'histogram' && kind !== 'horizontal_bar')) throw new KibanaPanelError('dimension', 'filters bucket');
    const [metric] = metrics;
    const targets: ConvertedTarget[] = [];
    for (const filter of list(fields(filterGroup.params).filters).map(fields)) {
      optionalTarget(targets, options, () => {
        const label = text(filter.label) || text(fields(filter.input).query) || metric.label;
        return makeTarget(options, viewId, [...clauses, ...readQuery(filter.input)], [{ ...metric, label }], [], 'range');
      });
    }
    const horizontal = kind === 'horizontal_bar' || list(params.categoryAxes).some((axis) => ['left', 'right'].includes(text(fields(axis).position)));
    if (horizontal) {
      return {
        type: 'barGauge',
        targets,
        custom: { orientation: 'horizontal', sortOrder: 'none' },
        options: ['count', 'distinct_count'].includes(metric.func) ? { standardOptions: { min: 0 } } : undefined,
      };
    }
    return { type: 'barchart', targets };
  }
  const groups = dimensions
    .filter((dimension) => dimension !== time)
    .map((agg) => {
      if (agg.type !== 'terms') throw new KibanaPanelError('dimension', String(agg.type));
      const params = fields(agg.params);
      let orderBy: Group['order_by'] = params.orderBy === '_key' ? '_key' : '_count';
      if (params.orderBy && params.orderBy !== '_count' && params.orderBy !== '_key') {
        const position = metricAggs.findIndex(({ id }) => id === params.orderBy);
        const metric = metrics[position];
        if (
          !metric ||
          (metric.func !== 'count' && (kind !== 'table' || !((metric.func === 'max' && params.order === 'desc') || (metric.func === 'min' && params.order === 'asc'))))
        ) {
          throw new KibanaPanelError('dimension', 'terms order');
        }
        if (metric.func !== 'count') orderBy = `_metric_${position}`;
      }
      if (params.otherBucket) options.warn('otherBucket', text(params.otherBucketLabel));
      if (params.missingBucket && kind !== 'table') options.warn('feature', 'Missing bucket');
      return {
        ...terms(params.field, params.size, params.order, orderBy, kind === 'table' ? 500 : 100),
        ...(params.missingBucket && kind === 'table' ? { missing_label: text(params.missingBucketLabel) || 'Missing' } : {}),
      };
    });
  if (groups.length > (kind === 'table' ? 3 : kind === 'pie' ? 1 : 2)) throw new KibanaPanelError('dimension', 'nested terms');
  if (kind === 'table') {
    if (time) throw new KibanaPanelError('dimension', 'date histogram table');
    const result = rangeTable(options, viewId, clauses, groups, metrics);
    const organizeOptions = result.transformationsNG?.[0]?.options;
    if (organizeOptions) {
      organizeOptions.renameByName = {
        ...fields(organizeOptions.renameByName),
        ...Object.fromEntries(
          dimensions
            .map(({ params }) => fields(params))
            .filter(({ customLabel }) => text(customLabel))
            .map(({ field, customLabel }) => [safeField(field), text(customLabel)]),
        ),
      } as JsonObject;
    }
    return result;
  }
  const interval = time ? histogramInterval({ sourceField: fields(time.params).field, params: time.params }, options, viewId) : undefined;
  const type = kind === 'metric' ? 'stat' : kind === 'gauge' ? 'gauge' : kind === 'pie' ? 'pie' : time ? 'timeseries' : 'barchart';
  const targets = metrics.map((metric) => makeTarget(options, viewId, clauses, [metric], groups, time ? 'series' : 'range', interval));
  if (time && groups.some(({ order_by }) => order_by !== '_key')) options.warn('feature', 'terms order in time series');
  const ranking = kind === 'horizontal_bar' && !time ? rankingOptions(groups, targets.length) : undefined;
  return {
    type: ranking ? 'barGauge' : type,
    targets,
    custom: ranking ?? (kind === 'pie' ? { donut: params.isDonut === true } : {}),
  };
}

function convertSearch(panel: KibanaPanel, object: SavedObject, options: Options): PanelContent {
  const attrs = object.attributes;
  const tabs = list(attrs.tabs).map(fields);
  const tabId = text(panel.config.tabId) || text(panel.config.savedSearchTabId);
  const tab = tabId ? tabs.find(({ id }) => id === tabId) : tabs[0];
  if (tabId && !tab) throw new KibanaPanelError('query', 'Discover tab');
  if (tabs.length > 1) options.warn('feature', 'additional Discover tabs');
  const savedSearch = tab ? fields(tab.attributes) : attrs;
  const source = searchSource(savedSearch);
  if (savedSearch.isTextBasedQuery === true) throw new KibanaPanelError('query', 'ES|QL');
  const viewId = viewReference(object, [text(source.indexRefName)].filter(Boolean), text(source.index));
  const columns = list(savedSearch.columns)
    .filter((value) => value && value !== '_source')
    .map(safeField);
  const runtimeField = columns.find((name) => options.views.get(viewId)?.runtimeFields.has(name));
  if (runtimeField) throw new KibanaPanelError('runtimeField', runtimeField);
  const savedSort = list(savedSearch.sort);
  const timeField = options.views.get(viewId)?.timeField || options.bindings.get(viewId)?.timeField;
  if (savedSort.length && (savedSort.length !== 1 || (timeField && list(savedSort[0])[0] !== timeField) || list(savedSort[0])[1] !== 'desc')) {
    options.warn('feature', 'Discover sort → timestamp desc');
  }
  return {
    type: 'tableNG',
    targets: [makeTarget(options, viewId, readSourceFilters(source), [], [], 'logs', undefined, 100)],
    transformationsNG: organize(columns),
  };
}

export function timeRange(value: unknown): IPanel['queryOptionsTime'] {
  if (!value) return;
  const config = fields(value);
  const start = text(config.from);
  const end = text(config.to);
  const validEndpoint = (endpoint: string) => /^\d{4}-\d\d-\d\dT/.test(endpoint) || /^now(?:[-+]\d+[yMwdhms])*(?:\/[yMwdhms])?$/.test(endpoint);
  if (!validEndpoint(start) || !validEndpoint(end)) throw new KibanaPanelError('timeRange');
  const range = { start, end };
  const resolved = parseRange(range);
  if (!resolved.start?.isValid() || !resolved.end?.isValid() || resolved.start.isAfter(resolved.end)) throw new KibanaPanelError('timeRange');
  return range;
}

function panelFormats(result: PanelContent, targets: ConvertedTarget[], warn: Options['warn']) {
  const options = result.options ?? {};
  const overrides: IPanel['overrides'] = result.overrides ?? [];
  if (!targets.length) return { options, overrides };

  const visible = targets.filter(({ hide }) => !hide);
  const defaultUnit = options.standardOptions?.unit ?? 'none';
  const first = visible[0]?.valueFormat;
  const unit = first?.unit ?? defaultUnit;
  const decimals = first?.decimals ?? options.standardOptions?.decimals;
  const sharedUnit = visible.every(({ valueFormat }) => (valueFormat?.unit ?? defaultUnit) === unit);
  const sharedPrecision = visible.every(({ valueFormat }) => (valueFormat?.decimals ?? options.standardOptions?.decimals) === decimals);
  const standardOptions = {
    ...options.standardOptions,
    unit: sharedUnit ? unit : defaultUnit,
    ...(sharedPrecision && decimals !== undefined ? { decimals } : {}),
  };
  if (result.type === 'stat' || result.type === 'timeseries') {
    const byQuery: IPanel['overrides'] = targets.flatMap(({ refId, valueFormat }) => {
      const format = { unit: defaultUnit, ...valueFormat };
      return format.unit !== standardOptions.unit || (format.decimals !== undefined && format.decimals !== standardOptions.decimals)
        ? [{ matcher: { id: 'byFrameRefID', value: refId }, properties: { standardOptions: format } }]
        : [];
    });
    return { options: { ...options, standardOptions }, overrides: [...overrides, ...byQuery] };
  }
  if (!sharedUnit || !sharedPrecision) warn('feature', 'different value formats in one chart');
  return { options: { ...options, standardOptions }, overrides };
}

export function convertPanel(
  panel: KibanaPanel,
  options: Options,
):
  | Pick<IPanel, 'name' | 'description' | 'type' | 'targets' | 'custom' | 'options' | 'overrides' | 'queryOptionsTime' | 'transformationsNG' | 'datasourceCate' | 'datasourceValue'>
  | undefined {
  const object = panel.object;
  let result: PanelContent;
  if (object?.type === 'lens') result = convertLens(object, options, panel.config.timeRange);
  else if (object?.type === 'visualization') result = convertVisualization(object, options);
  else if (object?.type === 'search') result = convertSearch(panel, object, options);
  else if (panel.type === 'markdown' && typeof panel.config.markdown === 'string')
    result = { type: 'text', targets: [], custom: { content: panel.config.markdown.replace(/</g, '&lt;').replace(/!\[/g, '['), mode: 'markdown' } };
  else throw new KibanaPanelError('panelType', object?.type || panel.type);
  if (!result.targets.length && result.type !== 'text') return;

  const range = result.targets.length ? result.queryOptionsTime ?? timeRange(panel.config.timeRange) : undefined;
  const targets = withRefs(result.targets);
  const formats = panelFormats(result, targets, options.warn);
  const groupLegendCounts = new Map<string, number>();
  for (const { groupLegend } of targets) {
    if (groupLegend) groupLegendCounts.set(groupLegend, (groupLegendCounts.get(groupLegend) ?? 0) + 1);
  }
  return {
    name: result.type === 'text' && panel.config.hidePanelTitles === true ? '' : panelTitle(panel),
    description: text(object?.attributes.description),
    type: result.type,
    targets: targets.map(({ valueFormat, groupLegend, ...target }) => {
      if (groupLegend) {
        const sharedGroups = (groupLegendCounts.get(groupLegend) ?? 0) > 1;
        target.legend = sharedGroups && target.legend ? `${target.legend} · ${groupLegend}` : groupLegend;
      }
      return target;
    }),
    ...(targets.length ? { datasourceCate: 'elasticsearch', datasourceValue: options.datasourceReference } : {}),
    ...formats,
    custom: {
      ...defaultCustomValuesMap[result.type as keyof typeof defaultCustomValuesMap],
      ...result.custom,
      ...(result.type === 'barGauge' ? { sizing: 'manual', minVizHeight: RANKING_BAR_HEIGHT, maxVizHeight: RANKING_BAR_HEIGHT } : {}),
    },
    ...(range ? { queryOptionsTime: range } : {}),
    ...(result.transformationsNG?.length ? { transformationsNG: result.transformationsNG } : {}),
  };
}
