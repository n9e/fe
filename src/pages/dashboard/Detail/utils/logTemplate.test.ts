import { createLogTemplate, type LogTemplateProps } from './logTemplate';

const params = { data_source_name: 'elasticsearch', data_source_id: '665', index: 'ds_test*', date_field: '@timestamp' };
const props: LogTemplateProps = {
  params,
  source: { id: 665, name: 'app-logs', plugin_type: 'elasticsearch' },
  labels: { total: 'Total', trend: 'Trend', records: 'Records' },
};

test.each(['elasticsearch', 'opensearch'])('uses the resolved %s index for the total, trend and records', (plugin_type) => {
  const template = createLogTemplate({ ...props, source: { ...props.source, plugin_type } });
  expect(template?.name).toBe('app-logs · ds_test*');
  const panels = template!.configs.panels;
  expect(panels.map((p) => p.type)).toEqual(['stat', 'timeseries', 'tableNG']);
  panels.forEach(({ targets: [target] }, index) => {
    expect(target.datasource).toEqual({ id: 665, cate: plugin_type });
    expect(target.query).toMatchObject({ index: 'ds_test*', date_field: '@timestamp', filter: '', filter_language: 'kql', value: { func: index === 2 ? 'rawData' : 'count' } });
  });
  expect(panels[2].targets[0]).toMatchObject({ resultType: 'logs', query: { limit: 50 } });
  expect(panels[0].custom.calc).toBe('sum');
});

test.each([{ data_source_id: '123' }, { data_source_name: 'doris' }, { index: '' }, { index: '*' }, { index: '$index' }, { date_field: '' }])(
  'avoids unscoped queries for %j',
  (change) => {
    expect(createLogTemplate({ ...props, params: { ...params, ...change } })).toBeUndefined();
  },
);

test.each(['doris', 'ck'])('limits %s queries to the topic table and selected time range', (cate) => {
  const input = {
    ...props,
    source: { ...props.source, plugin_type: cate },
    params: { data_source_name: cate, data_source_id: '665', database: 'app', table: 'logs', time_field: 'ts' },
  };
  const panels = createLogTemplate(input)!.configs.panels;
  panels.forEach((panel) => expect(panel.targets[0].query?.query).toContain('FROM `app`.`logs` WHERE $__timeFilter(`ts`)'));
  expect(panels[2].targets[0].query?.query).toContain('LIMIT 50');
  expect(createLogTemplate({ ...input, params: { ...input.params, table: 'log`s' } })).toBeUndefined();
});

test('cloud log panels require a complete target and never use another topic by default', () => {
  const input = {
    ...props,
    source: { ...props.source, plugin_type: 'aliyun-sls' },
    params: { data_source_id: '665', data_source_name: 'aliyun-sls', project: 'main', logstore: 'app' },
  };
  const panels = createLogTemplate(input)!.configs.panels;
  expect(panels).toHaveLength(1);
  expect(panels[0].targets[0]).toMatchObject({ resultType: 'logs', query: { project: 'main', logstore: 'app', mode: 'raw' } });
  expect(createLogTemplate({ ...input, params: { ...input.params, logstore: '' } })).toBeUndefined();
});
