/** @jest-environment jsdom */
jest.mock('@/utils/momentLocale', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/utils/constant', () => ({ IS_ENT: false }));

import { convertKibanaExport, KibanaFileError, parseKibanaExport } from './index';

const indexPattern = { id: 'logs', type: 'index-pattern', attributes: { title: 'uap-logs', name: '业务数据', timeFieldName: '@timestamp' } };
const searchIndexRef = { name: 'kibanaSavedObjectMeta.searchSourceJSON.index', type: 'index-pattern', id: 'logs' };
const searchAttrs = {
  columns: ['@timestamp', 'monitor.status'],
  sort: [['@timestamp', 'desc']],
  kibanaSavedObjectMeta: {
    searchSourceJSON: JSON.stringify({
      indexRefName: searchIndexRef.name,
      query: { query: 'application_zone:"uap"', language: 'kuery' },
      filter: [{ meta: { negate: true }, query: { match_phrase: { 'monitor.status': 'unknown' } } }],
    }),
  },
};

function objects(...rows: object[]) {
  return rows.map((row) => JSON.stringify(row)).join('\n');
}

function dashboard(id: string, panels: object[], references: object[] = [], attrs = {}) {
  return {
    id,
    type: 'dashboard',
    coreMigrationVersion: '8.8.0',
    typeMigrationVersion: '10.3.0',
    attributes: { title: id, panelsJSON: JSON.stringify(panels), ...attrs },
    references,
  };
}

function statPanel(metric: object = {}, secondary?: object) {
  return {
    panelIndex: 'stat',
    type: 'lens',
    gridData: { x: 24, y: 1, w: 24, h: 5 },
    embeddableConfig: {
      timeRange: { from: 'now-1h', to: 'now' },
      attributes: {
        title: '业务量',
        visualizationType: 'lnsMetric',
        state: {
          query: { query: 'lbm.logger:"END"', language: 'kuery' },
          visualization: { layerId: 'data', metricAccessor: 'count', ...(secondary ? { secondaryMetricAccessor: 'secondary' } : {}) },
          datasourceStates: {
            formBased: { layers: { data: { columns: { count: { operationType: 'count', ...metric }, ...(secondary ? { secondary } : {}) } } } },
          },
        },
      },
    },
  };
}

const statView = { type: 'index-pattern', id: 'logs', name: 'stat:indexpattern-datasource-layer-data' };
const bindings = new Map([['logs', { index: 'demo-uap-lbm-logs', timeField: '@timestamp' }]]);

it('reads all dashboards and resolves scoped inline Lens and modern saved Discover tabs', () => {
  const search = { id: 'detail', type: 'search', attributes: { title: '端口明细', tabs: [{ id: 'tab', attributes: searchAttrs }] }, references: [searchIndexRef] };
  const panel = { panelIndex: 'p', type: 'search', panelRefName: 'panel_p', gridData: { x: 0, y: 0, w: 24, h: 10 }, embeddableConfig: { tabId: 'tab' } };
  const original = objects(
    indexPattern,
    search,
    dashboard('业务', [statPanel()], [statView], {
      timeRestore: true,
      timeFrom: 'now-7d',
      timeTo: 'now',
      kibanaSavedObjectMeta: { searchSourceJSON: JSON.stringify({ filter: [{ meta: {}, query: { exists: { field: 'lbm.username' } } }] }) },
    }),
    dashboard('端口', [panel], [{ type: 'search', id: 'detail', name: 'p:panel_p' }]),
    { exportedCount: 4, missingRefCount: 0 },
  );
  const parsed = parseKibanaExport('\uFEFF' + original.replace(/\n/g, '\r\n'));
  const [business, ports] = convertKibanaExport(parsed, 8, bindings);
  expect(parsed.dashboards).toHaveLength(2);
  expect(business.savedRange).toEqual({ start: 'now-7d', end: 'now' });
  expect(business.configs.panels[0]).toMatchObject({
    type: 'stat',
    custom: { textMode: 'valueAndName' },
    options: { standardOptions: { unit: 'none' } },
    datasourceCate: 'elasticsearch',
    datasourceValue: '$' + '{kibana_es_datasource}',
    layout: { x: 12, y: 1, w: 12, h: 2 },
    queryOptionsTime: { start: 'now-1h', end: 'now' },
    targets: [
      {
        query: {
          syntax: 'sql',
          mode: 'timeSeries',
          keys: { valueKey: ['_metric_0'] },
        },
      },
    ],
  });
  const totalQuery = business.configs.panels[0].targets[0].query?.sql;
  expect(totalQuery).toContain('SELECT COUNT(*) AS "_metric_0"\nFROM "${kibana_index_1}"');
  expect(totalQuery).toContain('"@timestamp" >= CAST(\'$' + "{__from_date_iso}' AS DATETIME)");
  expect(totalQuery).toContain('"@timestamp" <= CAST(\'$' + "{__to_date_iso}' AS DATETIME)");
  expect(totalQuery).toContain('lbm.username:*');
  expect(totalQuery).toContain('lbm.logger:"END"');
  expect(business.configs.panels[0].targets[0]).not.toHaveProperty('datasource');
  expect(ports.configs.panels[0]).toMatchObject({
    type: 'tableNG',
    options: { standardOptions: { unit: 'none' } },
    transformationsNG: [{ options: { fields: ['@timestamp', 'monitor.status'] } }],
    targets: [
      {
        resultType: 'logs',
        query: { index: '$' + '{kibana_index_1}', values: [{ func: 'rawData' }], filter: '(application_zone:"uap") AND (NOT (monitor.status:"unknown"))' },
      },
    ],
  });
  expect(business.configs.var).toMatchObject([
    { name: 'kibana_es_datasource', type: 'datasource', defaultValue: 8 },
    {
      name: 'kibana_index_1',
      type: 'query',
      defaultValue: 'demo-uap-lbm-logs',
      datasource: { cate: 'elasticsearch', value: '$' + '{kibana_es_datasource}' },
      query: { query_type: 'index' },
    },
  ]);
  expect(business.issues).toEqual([]);
  expect(ports.issues).toEqual([]);
});

it.each([
  ['uap-logs', 'uap-logs'],
  ['uap-*', 'uap-*'],
  [' uap-logs, another-index ', 'uap-logs,another-index'],
])('keeps the mapped index %s and the precision of an explicit Kibana number format', (index, expectedIndex) => {
  const source = parseKibanaExport(objects(indexPattern, dashboard('业务', [statPanel({ params: { format: { id: 'number', params: { decimals: 2 } } } })], [statView])));
  const [draft] = convertKibanaExport(source, 8, new Map([['logs', { index, timeField: '@timestamp' }]]));
  expect(draft.configs.var[1]).toMatchObject({ type: 'query', defaultValue: expectedIndex, query: { query_type: 'index' } });
  expect(draft.configs.var[1].query).toEqual({ query_type: 'index' });
  expect(draft.issues.some(({ reason }) => reason === 'indexOptions')).toBe(/[*?,]/.test(expectedIndex));
  expect(draft.configs.panels[0].options.standardOptions).toEqual({ unit: 'none', decimals: 2 });
});

it.each([
  [
    { id: 'percent', params: { decimals: 1 } },
    { unit: 'percentUnit', decimals: 1 },
  ],
  [
    { id: 'bytes', params: { pattern: '0.00bd' } },
    { unit: 'bytesSI', decimals: 2 },
  ],
  [
    { id: 'custom', params: { pattern: '0.0%' } },
    { unit: 'percentUnit', decimals: 1 },
  ],
  [
    { id: 'number', params: { suffix: '笔', decimals: 0 } },
    { unit: '笔', decimals: 0 },
  ],
  [
    { id: 'duration', params: { fromUnit: 'seconds', toUnit: 'asSeconds', decimals: 0 } },
    { unit: 's', decimals: 0 },
  ],
])('keeps the specified Lens value format %j', (format, expected) => {
  const source = parseKibanaExport(objects(indexPattern, dashboard('业务', [statPanel({ params: { format } })], [statView])));
  const [draft] = convertKibanaExport(source, 8, bindings);
  expect(draft.configs.panels[0].options.standardOptions).toEqual(expected);
  expect(draft.issues).toEqual([]);
});

it('uses the data view formatter unless the metric has its own explicit format', () => {
  const view = { ...indexPattern, attributes: { ...indexPattern.attributes, fieldFormatMap: JSON.stringify({ 'api.bytes': { id: 'bytes' } }) } };
  const metric = { operationType: 'sum', sourceField: 'api.bytes' };
  const source = parseKibanaExport(
    objects(view, dashboard('默认', [statPanel(metric)], [statView]), dashboard('显式普通数字', [statPanel({ ...metric, params: { format: { id: 'number' } } })], [statView])),
  );
  const drafts = convertKibanaExport(source, 8, bindings);
  expect(drafts.map(({ configs }) => configs.panels[0].options.standardOptions?.unit)).toEqual(['bytesIEC', 'none']);
});

it('shows the previous hour count as the label of a single rolling Lens Stat value', () => {
  const panel = statPanel(
    { label: '当前业务量', params: { format: { id: 'number', params: { decimals: 0 } } } },
    { label: '1小时前业务量', operationType: 'count', timeShift: '1h' },
  );
  panel.embeddableConfig.timeRange = { from: 'now-1m', to: 'now' };
  const source = parseKibanaExport(objects(indexPattern, dashboard('业务', [panel], [statView])));
  const [draft] = convertKibanaExport(source, 8, bindings);
  const result = draft.configs.panels[0];
  expect(result.custom.textMode).toBe('valueAndName');
  expect(result.options.standardOptions).toEqual({ unit: 'none', decimals: 0 });
  expect(result.targets).toHaveLength(1);
  expect(result.targets[0]).toMatchObject({
    refId: 'A',
    legend: '当前业务量 · 1小时前业务量 {{_previous_hour}}',
    query: { syntax: 'sql', mode: 'timeSeries', keys: { valueKey: ['_metric_0'], labelKey: ['_previous_hour'] } },
  });
  const sql = result.targets[0].query?.sql;
  expect(sql).toContain(`COUNT(CASE WHEN "@timestamp" >= CAST('\${__from_date_iso}' AS DATETIME)`);
  expect(sql).toContain(`CAST(COUNT(CASE WHEN "@timestamp" >= DATE_ADD('hour', -1, CAST('\${__from_date_iso}' AS DATETIME))`);
  expect(sql).toContain(`"@timestamp" <= DATE_ADD('hour', -1, CAST('\${__to_date_iso}' AS DATETIME)) THEN 1 END) AS KEYWORD) AS "_previous_hour"`);
  expect(sql).toContain(') OR ("@timestamp" >= DATE_ADD');
  expect(sql).toContain('lbm.logger:"END"');
  expect(result.queryOptionsTime).toEqual({ start: 'now-1m', end: 'now' });
  expect(draft.issues).toEqual([]);
});

it('keeps the current Lens count if the historical count uses a different filter', () => {
  const panel = statPanel({ label: '当前业务量' }, { label: '1小时前业务量', operationType: 'count', timeShift: '1h', filter: 'lbm.logger:"START"' });
  const source = parseKibanaExport(objects(indexPattern, dashboard('业务', [panel], [statView])));
  const [draft] = convertKibanaExport(source, 8, bindings);
  expect(draft.configs.panels[0].targets).toEqual([expect.objectContaining({ refId: 'A', legend: '当前业务量' })]);
  expect(draft.issues).toEqual([{ panel: '业务量', reason: 'timeShift', detail: '1小时前业务量', action: 'degraded' }]);
});

it('uses the native Yesterday range for a single Lens Stat shifted one calendar day', () => {
  const panel = statPanel({ label: '昨日业务量', timeShift: '1d', filter: 'lbm.logger:"END"' });
  panel.embeddableConfig.timeRange = { from: 'now/d', to: 'now/d' };
  const source = parseKibanaExport(objects(indexPattern, dashboard('业务', [panel], [statView])));
  const [draft] = convertKibanaExport(source, 8, bindings);
  const result = draft.configs.panels[0];
  expect(result.queryOptionsTime).toEqual({ start: 'now-1d/d', end: 'now-1d/d' });
  expect(result.targets).toHaveLength(1);
  expect(result.targets[0]).toMatchObject({ refId: 'A', legend: '昨日业务量' });
  expect(result.targets[0].query?.sql).toContain('lbm.logger:"END"');
  expect(draft.issues).toEqual([]);
});

it('removes only the Kibana conversion suffix from an inline Lens fallback title', () => {
  const lens = statPanel();
  const attrs = { ...lens.embeddableConfig.attributes, title: '业务量（已转换）' };
  const inline = { ...lens, embeddableConfig: { ...lens.embeddableConfig, attributes: attrs } };
  const saved = { type: 'lens', id: 'saved', attributes: attrs, references: [{ ...statView, name: 'indexpattern-datasource-layer-data' }] };
  const referenced = { type: 'lens', panelIndex: 'stat', panelRefName: 'savedRef' };
  const source = parseKibanaExport(
    objects(
      indexPattern,
      saved,
      dashboard('内联', [inline], [statView]),
      dashboard('覆盖', [{ ...inline, title: '单独设置（已转换）' }], [statView]),
      dashboard('引用', [referenced], [{ name: 'stat:savedRef', type: 'lens', id: 'saved' }]),
    ),
  );
  const drafts = convertKibanaExport(source, 8, bindings);
  expect(drafts.map(({ configs }) => configs.panels[0].name)).toEqual(['业务量', '单独设置（已转换）', '业务量（已转换）']);
});

it('finds an inline Lens data view when the state is saved as JSON text', () => {
  const panel = {
    type: 'lens',
    embeddableConfig: {
      attributes: {
        title: '业务量',
        visualizationType: 'lnsMetric',
        state: JSON.stringify({
          visualization: { layerId: 'data', metricAccessor: 'count' },
          datasourceStates: { formBased: { layers: { data: { indexPatternId: 'logs', columns: { count: { operationType: 'count' } } } } } },
        }),
      },
    },
  };
  const source = parseKibanaExport(objects(indexPattern, dashboard('serialized-lens', [panel])));
  expect(source.views).toMatchObject([{ id: 'logs', index: 'uap-logs', timeField: '@timestamp' }]);
  const [draft] = convertKibanaExport(source, 8, bindings);
  expect(draft.configs.panels).toMatchObject([{ name: '业务量', type: 'stat' }]);
});

it('reads classic Discover and exposes a missing data view for explicit mapping', () => {
  const source = parseKibanaExport(
    objects(
      { id: 'search', type: 'search', attributes: { title: '查询', ...searchAttrs }, references: [searchIndexRef] },
      dashboard(
        '端口',
        [
          { panelIndex: 'a', panelRefName: 'a', type: 'search' },
          { panelIndex: 'b', panelRefName: 'b', type: 'search' },
        ],
        [
          { name: 'a:a', type: 'search', id: 'search' },
          { name: 'b:b', type: 'search', id: 'missing' },
        ],
      ),
    ),
  );
  const [unbound] = convertKibanaExport(source, 1, new Map());
  expect(source.views).toEqual([expect.objectContaining({ id: 'logs', missing: true, index: '' })]);
  expect(unbound.configs.panels).toEqual([]);
  expect(unbound.issues.map(({ reason }) => reason)).toEqual(['missingBinding', 'missingObject']);
  const [mapped] = convertKibanaExport(source, 1, bindings);
  expect(mapped.configs.panels).toHaveLength(1);
  expect(mapped.issues).toEqual([expect.objectContaining({ reason: 'missingObject', detail: 'search/missing' })]);
});

it('reports deferred time shifts and unsupported dashboard filters', () => {
  const parsed = parseKibanaExport(
    objects(
      indexPattern,
      dashboard('shift', [statPanel({ timeShift: '1d' })], [statView]),
      dashboard('previous', [statPanel({ timeShift: 'previous' })], [statView]),
      dashboard('filter', [statPanel()], [statView], { kibanaSavedObjectMeta: { searchSourceJSON: JSON.stringify({ filter: [{ query: { script: {} } }] }) } }),
    ),
  );
  const [shift, previous, filter] = convertKibanaExport(parsed, 1, bindings);
  expect(shift.configs.panels).toHaveLength(0);
  expect(shift.issues).toEqual([expect.objectContaining({ reason: 'timeShift', action: 'dropped' })]);
  expect(previous.configs.panels).toHaveLength(0);
  expect(previous.issues).toEqual([expect.objectContaining({ reason: 'timeShift' })]);
  expect(filter.configs.panels).toHaveLength(0);
  expect(filter.issues).toEqual([expect.objectContaining({ reason: 'filter' })]);
});

it('omits the heading of a Markdown panel when Kibana hides its title', () => {
  const content = '## Dashboard notes';
  const vis = {
    id: 'notes',
    type: 'visualization',
    attributes: { title: 'Notes', visState: JSON.stringify({ type: 'markdown', params: { markdown: content } }) },
  };
  const panels = [
    { type: 'visualization', panelIndex: 'hidden', panelRefName: 'p', embeddableConfig: { hidePanelTitles: true } },
    { type: 'visualization', panelIndex: 'visible', panelRefName: 'p' },
  ];
  const refs = panels.map(({ panelIndex }) => ({ type: 'visualization', name: panelIndex + ':p', id: vis.id }));
  const source = parseKibanaExport(objects(vis, dashboard('notes', panels, refs)));
  const [draft] = convertKibanaExport(source, 8, bindings);
  expect(draft.configs.panels).toMatchObject([
    { name: '', type: 'text', custom: { content, mode: 'markdown' } },
    { name: 'Notes', type: 'text', custom: { content, mode: 'markdown' } },
  ]);
});

it.each([
  ['histogram', 'left', 'barGauge'],
  ['horizontal_bar', undefined, 'barGauge'],
  ['histogram', 'bottom', 'barchart'],
])('converts a %s filters chart with category axis at %s into %s', (type, position, expectedType) => {
  const filters = [
    { label: 'Running', input: { query: 'summary.up:1', language: 'kuery' } },
    { label: 'Closed', input: { query: 'summary.down:1', language: 'kuery' } },
  ];
  const vis = {
    id: 'status',
    type: 'visualization',
    attributes: {
      title: 'Status',
      kibanaSavedObjectMeta: searchAttrs.kibanaSavedObjectMeta,
      visState: JSON.stringify({
        type,
        params: { categoryAxes: [{ position, show: false }] },
        aggs: [
          { type: 'cardinality', schema: 'metric', params: { field: 'monitor.id' } },
          { type: 'filters', schema: 'group', params: { filters } },
        ],
      }),
    },
    references: [searchIndexRef],
  };
  const panels = [{ type: 'visualization', panelIndex: 'status', panelRefName: 'p' }];
  const refs = [{ type: 'visualization', name: 'status:p', id: vis.id }];
  const source = parseKibanaExport(objects(indexPattern, vis, dashboard('ports', panels, refs)));
  const [draft] = convertKibanaExport(source, 8, bindings);
  expect(draft.issues).toEqual([]);
  const [panel] = draft.configs.panels;
  expect(panel.type).toBe(expectedType);
  expect(panel.targets).toMatchObject(
    filters.map(({ label, input }) => ({
      legend: label,
      query: {
        syntax: 'sql',
        sql: expect.stringContaining(input.query),
        keys: { valueKey: ['_metric_0'] },
      },
    })),
  );
  if (expectedType === 'barGauge') {
    expect(panel.custom).toMatchObject({ orientation: 'horizontal', sortOrder: 'none', sizing: 'manual', minVizHeight: 24, maxVizHeight: 24 });
    expect(panel.options.standardOptions).toMatchObject({ min: 0, unit: 'none' });
  }
});

it('formats the last monitoring timestamp via a table override on the mapped date field', () => {
  const vis = {
    id: 'ports-table',
    type: 'visualization',
    attributes: {
      title: '端口监控列表',
      kibanaSavedObjectMeta: searchAttrs.kibanaSavedObjectMeta,
      visState: JSON.stringify({
        type: 'table',
        aggs: [
          { type: 'max', id: '1', schema: 'metric', params: { field: '@timestamp', customLabel: '最后监控时间' } },
          { type: 'terms', id: '2', schema: 'bucket', params: { field: 'url.full', orderBy: '1', order: 'desc', size: 500 } },
        ],
      }),
    },
    references: [searchIndexRef],
  };
  const source = parseKibanaExport(
    objects(indexPattern, vis, dashboard('ports', [{ type: 'visualization', panelIndex: 'table', panelRefName: 'p' }], [{ type: 'visualization', id: vis.id, name: 'table:p' }])),
  );
  const [draft] = convertKibanaExport(source, 8, new Map(source.views.map(({ id, index }) => [id, { index, timeField: 'event.time' }])));
  const [panel] = draft.configs.panels;
  expect(panel.targets[0].query).toMatchObject({ syntax: 'sql', mode: 'raw', sql: expect.stringContaining('MAX(CAST("event.time" AS LONG)) AS "_metric_0"') });
  expect(panel.overrides).toMatchObject([
    {
      matcher: { id: 'byName', value: '最后监控时间' },
      properties: { standardOptions: { unit: 'datetimeMilliseconds', dateFormat: 'YYYY-MM-DD HH:mm:ss.SSS' } },
    },
  ]);
});

it('recognizes explicit index patterns in old TSVB and renders status bars at full opacity', () => {
  const view = {
    id: 'status',
    type: 'visualization',
    attributes: {
      title: '状态时序',
      visState: JSON.stringify({
        type: 'metrics',
        params: {
          type: 'timeseries',
          index_pattern: 'heartbeat-7*',
          time_field: '@timestamp',
          use_kibana_indexes: false,
          interval: '>=5m',
          series: [
            {
              chart_type: 'bar',
              fill: 0.5,
              metrics: [{ id: 'm', type: 'cardinality', field: 'monitor.id' }],
              split_mode: 'terms',
              terms_field: 'monitor.status',
              terms_size: '2',
              terms_order_by: '_key',
            },
          ],
        },
      }),
    },
  };
  const source = parseKibanaExport(
    objects(view, dashboard('ports', [{ type: 'visualization', panelIndex: 't', panelRefName: 'p' }], [{ type: 'visualization', id: 'status', name: 't:p' }])),
  );
  const mapping = new Map([[source.views[0].id, { index: 'demo-uap-port-checks', timeField: '@timestamp' }]]);
  const [converted] = convertKibanaExport(source, 1, mapping);
  expect(converted.configs.panels[0]).toMatchObject({
    type: 'timeseries',
    custom: { drawStyle: 'bars', fillOpacity: 1 },
    options: { standardOptions: { unit: 'none' } },
    targets: [
      {
        query: { values: [{ func: 'distinct_count', field: 'monitor.id' }], interval: 5, interval_unit: 'min', group_by: [{ field: 'monitor.status', order_by: '_key', size: 2 }] },
      },
    ],
  });
});

it('uses an explicit TSVB value suffix on the imported chart', () => {
  const vis = {
    id: 'series',
    type: 'visualization',
    attributes: {
      title: '交易笔数',
      visState: JSON.stringify({
        type: 'metrics',
        params: {
          type: 'timeseries',
          index_pattern: 'uap-logs',
          time_field: '@timestamp',
          series: [{ formatter: 'number', value_template: '{{value}}笔', metrics: [{ type: 'count' }] }],
        },
      }),
    },
  };
  const refs = [{ type: 'visualization', name: 'a:p', id: 'series' }];
  const source = parseKibanaExport(objects(vis, dashboard('业务', [{ type: 'visualization', panelIndex: 'a', panelRefName: 'p' }], refs)));
  const mapping = new Map([[source.views[0].id, { index: 'demo-uap-lbm-logs', timeField: '@timestamp' }]]);
  const [draft] = convertKibanaExport(source, 8, mapping);
  expect(draft.configs.panels[0]).toMatchObject({ type: 'timeseries', options: { standardOptions: { unit: '笔' } } });
});

it.each([
  ['{wrong}', 'badLine'],
  [objects(indexPattern), 'noDashboards'],
  [objects(dashboard('d', []), dashboard('d', [])), 'duplicate'],
  [objects({ ...dashboard('d', []), coreMigrationVersion: '7.17.0' }), 'legacyVersion'],
])('reports invalid and ambiguous export files', (input, code) => {
  expect(() => parseKibanaExport(input)).toThrow(KibanaFileError);
  expect(() => parseKibanaExport(input)).toThrow(expect.objectContaining({ code }));
});

it('does not broaden a query when the stored dashboard search source is malformed', () => {
  const source = parseKibanaExport(
    objects(
      indexPattern,
      dashboard('malformed', [statPanel()], [statView], {
        kibanaSavedObjectMeta: { searchSourceJSON: ['unexpected'] },
      }),
    ),
  );
  const [draft] = convertKibanaExport(source, 1, bindings);
  expect(draft.configs.panels).toHaveLength(0);
  expect(draft.issues).toEqual([expect.objectContaining({ reason: 'invalidPanel' })]);
});

it('uses the first TSVB gauge series even when marked hidden in the export', () => {
  const gauge = {
    id: 'warning',
    type: 'visualization',
    attributes: {
      title: '预警',
      visState: JSON.stringify({
        type: 'metrics',
        params: {
          type: 'gauge',
          time_range_mode: 'entire_time_range',
          index_pattern: 'demo-uap-lbm-logs',
          time_field: '@timestamp',
          gauge_max: '500000',
          filter: { query: 'lbm.name: *TA账户*', language: 'kuery' },
          series: [
            { hidden: true, label: '当前预警值', split_mode: 'terms', terms_field: 'lbm.name', metrics: [{ type: 'count' }] },
            { label: '过去一周', offset_time: '1w', metrics: [{ type: 'count' }, { type: 'series_agg', function: 'mean' }] },
          ],
        },
      }),
    },
  };
  const source = parseKibanaExport(
    objects(gauge, dashboard('gauges', [{ type: 'visualization', panelIndex: 'a', panelRefName: 'p' }], [{ name: 'a:p', type: 'visualization', id: 'warning' }])),
  );
  const config = new Map(source.views.map(({ id, index, timeField }) => [id, { index, timeField }]));
  const [converted] = convertKibanaExport(source, 1, config);
  const panel = converted.configs.panels[0];
  expect(panel.options.standardOptions).toMatchObject({ unit: 'none', max: 500000 });
  expect(panel.targets).toHaveLength(1);
  expect(panel.targets[0].query).toMatchObject({ syntax: 'sql', sql: expect.stringContaining('lbm.name:*TA账户*'), keys: { labelKey: ['lbm.name'] } });
  expect(panel.targets[0].query).not.toHaveProperty('time_shift_seconds');
});

it('links the same native ES controls to SQL and DSL series', () => {
  const control = {
    id: 'control',
    type: 'visualization',
    attributes: {
      title: '控制器',
      visState: JSON.stringify({
        type: 'input_control_vis',
        params: {
          useTimeFilter: false,
          controls: [{ type: 'list', fieldName: 'lbm.username', label: '机构名称', indexPatternRefName: 'view', options: { type: 'terms', multiselect: true, size: 100 } }],
        },
      }),
    },
    references: [{ name: 'view', type: 'index-pattern', id: 'logs' }],
  };
  const trend = {
    panelIndex: 'trend',
    type: 'lens',
    embeddableConfig: {
      attributes: {
        title: '业务时序',
        visualizationType: 'lnsXY',
        state: {
          query: { language: 'kuery', query: 'lbm.logger:"END"' },
          visualization: { layers: [{ layerId: 'data', seriesType: 'line', xAccessor: 'time', accessors: ['count'] }] },
          datasourceStates: {
            formBased: {
              layers: {
                data: {
                  indexPatternId: 'logs',
                  columns: {
                    time: { operationType: 'date_histogram', sourceField: '@timestamp' },
                    count: { operationType: 'count', label: '业务量' },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
  const controlPanel = { type: 'visualization', panelIndex: 'a', panelRefName: 'p' };
  const controlRef = { name: 'a:p', type: 'visualization', id: 'control' };
  const source = parseKibanaExport(
    objects(indexPattern, control, dashboard('controls', [controlPanel, statPanel({ filter: { language: 'kuery', query: 'not lbm.id: U0113*' } }), trend], [controlRef, statView])),
  );
  const [draft] = convertKibanaExport(source, 1, bindings);
  const controlVariable = draft.configs.var.find(({ name }) => name === 'kibana_lbm_username')!;
  expect(controlVariable).toMatchObject({
    label: '机构名称',
    multi: true,
    allOption: true,
    allValue: "NULLIF(' OR *:* OR ', ' OR *:* OR ')",
    datasource: { value: '$' + '{kibana_es_datasource}' },
    config: { index: 'demo-uap-lbm-logs', date_field: '@timestamp' },
  });
  expect(JSON.parse(controlVariable.definition)).toEqual({ find: 'terms', field: 'lbm.username', size: 100, orderBy: 'doc_count', order: 'desc' });
  const query = draft.configs.panels[0].targets[0].query;
  expect(query?.sql).toContain('"lbm.username" IN ($' + '{kibana_lbm_username:sqlstring})');
  expect(query?.sql).toContain("NOT QUERY('lbm.id:U0113*'");
  expect(query).not.toHaveProperty('aggregation_scope');
  const trendQuery = draft.configs.panels[1].targets[0].query;
  expect(trendQuery).toMatchObject({
    filter: '(lbm.logger:"END") AND (lbm.username:($' + '{kibana_lbm_username:lucene} (NOT *:*)))',
    filter_language: 'lucene',
    values: [{ func: 'count' }],
  });
  expect(draft.issues.some(({ reason }) => reason === 'controlFilter')).toBe(false);
  expect(draft.issues).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ panel: '控制器', reason: 'controlVariables', action: 'converted' }),
      expect.objectContaining({ panel: '控制器', reason: 'controlIndex', action: 'degraded' }),
      expect.objectContaining({ panel: '控制器', reason: 'controlTimeRange', action: 'degraded' }),
    ]),
  );

  const dslOnly = parseKibanaExport(objects(indexPattern, control, dashboard('dsl-only', [controlPanel, trend], [controlRef])));
  const [dslDraft] = convertKibanaExport(dslOnly, 1, bindings);
  expect(dslDraft.configs.var.map(({ name }) => name)).toEqual(['kibana_es_datasource', 'kibana_index_1', 'kibana_lbm_username']);

  const sqlOnly = parseKibanaExport(objects(indexPattern, control, dashboard('sql-only', [controlPanel, statPanel()], [controlRef, statView])));
  const [sqlDraft] = convertKibanaExport(sqlOnly, 1, bindings);
  expect(sqlDraft.configs.var.find(({ name }) => name === 'kibana_lbm_username')?.allValue).toBe('NULL');

  trend.embeddableConfig.attributes.state.query.query = 'lbm.cost >= 100';
  const withRange = parseKibanaExport(objects(indexPattern, control, dashboard('kql-range', [controlPanel, trend], [controlRef])));
  const [rangeDraft] = convertKibanaExport(withRange, 1, bindings);
  expect(rangeDraft.configs.panels[0].targets[0].query).toMatchObject({ filter_language: 'kql', filter: 'lbm.cost >= 100' });
  expect(rangeDraft.configs.var.map(({ name }) => name)).toEqual(['kibana_es_datasource', 'kibana_index_1']);
  expect(rangeDraft.issues).toContainEqual({ panel: '业务时序', reason: 'controlFilter', action: 'degraded', detail: '' });
  expect(rangeDraft.issues).toContainEqual({ panel: '控制器', reason: 'controlUnused', action: 'dropped', detail: '机构名称' });
});

it('keeps a flat SQL table and reports the difference from nested terms limits', () => {
  const vis = {
    id: 'nested',
    type: 'visualization',
    attributes: {
      title: '端口列表',
      kibanaSavedObjectMeta: searchAttrs.kibanaSavedObjectMeta,
      visState: JSON.stringify({
        type: 'table',
        aggs: [
          { type: 'max', id: '1', schema: 'metric', params: { field: '@timestamp' } },
          { type: 'terms', id: '2', schema: 'bucket', params: { field: 'url.full', orderBy: '1', order: 'desc', size: 500 } },
          { type: 'terms', id: '3', schema: 'bucket', params: { field: 'agent.hostname', orderBy: '1', order: 'desc', size: 2, missingBucket: true, missingBucketLabel: '未知' } },
        ],
      }),
    },
    references: [searchIndexRef],
  };
  const panels = [{ type: 'visualization', panelIndex: 'table', panelRefName: 'p' }];
  const refs = [{ type: 'visualization', id: vis.id, name: 'table:p' }];
  const [draft] = convertKibanaExport(parseKibanaExport(objects(indexPattern, vis, dashboard('ports', panels, refs))), 8, bindings);
  const [panel] = draft.configs.panels;
  expect(panel.targets[0].query?.sql).toContain('GROUP BY "url.full", COALESCE("agent.hostname", \'未知\')');
  expect(panel.targets[0].query?.sql).toContain('ORDER BY "_metric_0" DESC');
  expect(draft.issues).toEqual([{ panel: '端口列表', reason: 'groupedTopN', detail: 'url.full (500) / agent.hostname (2)', action: 'degraded' }]);
});

it('uses fixed-height rankings and keeps display names separate from group and metric keys', () => {
  function histogramPanel(id: string, seriesType: string, x: number, accessors = ['volume']) {
    return {
      panelIndex: id,
      type: 'lens',
      gridData: { x, y: 15, w: 24, h: 16 },
      embeddableConfig: {
        attributes: {
          title: id,
          visualizationType: 'lnsXY',
          state: {
            visualization: { layers: [{ layerId: 'data', seriesType, xAccessor: 'vendor', accessors }] },
            datasourceStates: {
              formBased: {
                layers: {
                  data: {
                    indexPatternId: 'logs',
                    columns: {
                      vendor: { operationType: 'terms', sourceField: 'lbm.username', params: { size: 10, orderDirection: 'desc' } },
                      volume: { operationType: 'count', label: '业务量' },
                      latency: { operationType: 'sum', sourceField: 'lbm.cost', label: '总耗时' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    };
  }
  const unusualField = histogramPanel('hyphenated', 'bar', 24);
  unusualField.embeddableConfig.attributes.state.datasourceStates.formBased.layers.data.columns.vendor.sourceField = 'service-name';
  const source = parseKibanaExport(
    objects(
      indexPattern,
      dashboard('ranks', [
        histogramPanel('horizontal', 'bar_horizontal', 0),
        histogramPanel('vertical', 'bar', 24),
        histogramPanel('multiple', 'bar', 0, ['volume', 'latency']),
        unusualField,
      ]),
    ),
  );
  const [draft] = convertKibanaExport(source, 8, bindings);
  const [horizontal, vertical, multiple, hyphenated] = draft.configs.panels;
  expect(horizontal).toMatchObject({
    type: 'barGauge',
    options: { standardOptions: { unit: 'none' } },
    custom: { orientation: 'horizontal', sortOrder: 'desc', sizing: 'manual', minVizHeight: 24, maxVizHeight: 24 },
    targets: [{ legend: '{{lbm.username}}' }],
    layout: { y: 8, h: 9 },
  });
  expect(vertical).toMatchObject({ type: 'barchart', options: { standardOptions: { unit: 'none' } }, targets: [{ legend: '{{lbm.username}}' }], layout: { y: 8, h: 9 } });
  expect(multiple.targets.map(({ legend }) => legend)).toEqual(['业务量 · {{lbm.username}}', '总耗时 · {{lbm.username}}']);
  expect(hyphenated.targets[0].legend).toBeUndefined();
  expect(draft.configs.var).toHaveLength(2);
});

it('keeps a Lens unique count on the standard Elasticsearch query path', () => {
  const panel = {
    panelIndex: 'ports',
    type: 'lens',
    embeddableConfig: {
      attributes: {
        visualizationType: 'lnsXY',
        state: {
          visualization: { layers: [{ layerId: 'data', seriesType: 'line', xAccessor: 'time', accessors: ['uniquePorts'] }] },
          datasourceStates: {
            formBased: {
              layers: {
                data: {
                  indexPatternId: 'logs',
                  columns: {
                    time: { operationType: 'date_histogram', sourceField: '@timestamp', params: { interval: '5m' } },
                    uniquePorts: { operationType: 'unique_count', label: 'Distinct ports', sourceField: 'monitor.id' },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
  const source = parseKibanaExport(objects(indexPattern, dashboard('ports', [panel])));
  const [draft] = convertKibanaExport(source, 8, bindings);

  expect(draft.issues).toEqual([]);
  const query = draft.configs.panels[0].targets[0].query;
  expect(query).toMatchObject({
    interval: 5,
    interval_unit: 'min',
    values: [{ func: 'distinct_count', field: 'monitor.id' }],
  });
  expect(query).not.toHaveProperty('aggregation_scope');
});
