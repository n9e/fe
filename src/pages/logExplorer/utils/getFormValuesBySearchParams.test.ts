const datasourceCateEnum = {
  doris: 'doris',
  ck: 'ck',
  aliyunSLS: 'aliyunSLS',
  elasticsearch: 'elasticsearch',
  opensearch: 'opensearch',
  loki: 'loki',
  victorialogs: 'victorialogs',
  huaweiLTS: 'huaweiLTS',
  tencentCLS: 'tencentCLS',
  cloudwatchLogs: 'cloudwatchLogs',
  bceBLS: 'bceBLS',
  volcTLS: 'volc-tls',
  guance: 'guance',
};

jest.mock('@/utils/constant', () => ({ DatasourceCateEnum: datasourceCateEnum }));
jest.mock('@/components/TimeRangePicker', () => ({
  isMathString: (value: unknown) => typeof value === 'string' && /^(now|now[+-])/.test(value),
}));

import queryString from 'query-string';
import getFormValuesBySearchParams, { getLocationSearchByFormValues } from './getFormValuesBySearchParams';

describe('火山云 TLS 分享链接参数', () => {
  const formValues = {
    datasourceCate: datasourceCateEnum.volcTLS,
    datasourceValue: 12,
    query: {
      range: { start: 'now-1h', end: 'now' },
      mode: 'metric',
      submode: 'timeSeries',
      project: 'project-a',
      topic: 'topic-a',
      query: 'status:500',
      organizeFields: ['host', 'message'],
      keys: { labelKey: ['host'], valueKey: ['count'], timeKey: 'time' },
    },
  };

  it('序列化当前查询条件', () => {
    expect(getLocationSearchByFormValues(formValues)).toContain('data_source_name=volc-tls');
    expect(getLocationSearchByFormValues(formValues)).toContain('project=project-a');
    expect(getLocationSearchByFormValues(formValues)).toContain('topic=topic-a');
  });

  it('可从分享链接参数还原查询条件', () => {
    expect(
      getFormValuesBySearchParams({
        data_source_name: 'volc-tls',
        data_source_id: '12',
        start: 'now-1h',
        end: 'now',
        mode: 'metric',
        submode: 'timeSeries',
        project: 'project-a',
        topic: 'topic-a',
        query: 'status:500',
        organize_fields: 'host',
        labelKey: 'host',
        valueKey: 'count',
        timeKey: 'time',
      }),
    ).toEqual({
      datasourceCate: 'volc-tls',
      datasourceValue: 12,
      query: {
        range: { start: 'now-1h', end: 'now' },
        mode: 'metric',
        submode: 'timeSeries',
        project: 'project-a',
        topic: 'topic-a',
        query: 'status:500',
        organizeFields: ['host'],
        keys: { labelKey: ['host'], valueKey: ['count'], timeKey: 'time' },
      },
    });
  });
});

it('round-trips the Guance index, filter, time range and displayed fields', () => {
  const formValues = {
    datasourceCate: 'guance',
    datasourceValue: 15,
    query: {
      index: 'nginx-access',
      query: 'status = "error"',
      range: { start: 'now-1h', end: 'now' },
      organizeFields: ['message', 'status'],
    },
  };
  const search = getLocationSearchByFormValues(formValues);
  expect(search).toContain('index=nginx-access');
  expect(
    getFormValuesBySearchParams({
      data_source_name: formValues.datasourceCate,
      data_source_id: String(formValues.datasourceValue),
      index: formValues.query.index,
      query: formValues.query.query,
      start: formValues.query.range.start,
      end: formValues.query.range.end,
      organize_fields: formValues.query.organizeFields,
    }),
  ).toEqual(formValues);
});

describe('日志检索展示设置', () => {
  const sources: [string, Record<string, string>][] = [
    ['elasticsearch', { index: 'logs-*' }],
    ['elasticsearch', { mode: 'index-patterns', index_pattern: '123' }],
    ['opensearch', { index: 'app' }],
    ['doris', { database: 'logs', table: 'app' }],
    ['ck', { database: 'logs', table: 'app' }],
    ['loki', { mode: 'raw' }],
    ['victorialogs', { mode: 'raw' }],
    ['aliyunSLS', { project: 'test', logstore: 'app' }],
    ['huaweiLTS', { group_id: 'group', stream_id: 'app' }],
    ['tencentCLS', { logNamespace: 'ns', logSource: 'app' }],
    ['volc-tls', { project: 'project', topic: 'app' }],
    ['bceBLS', { project: 'project', logstore: 'logs' }],
    ['guance', { index: 'app' }],
    ['cloudwatchLogs', { region: 'region', log_group_names: 'app', vizType: 'table' }],
  ];
  const base = { data_source_name: 'elasticsearch', data_source_id: '9', index: 'app' };
  it.each(sources)('%s 分享保留列顺序、特殊字符、时间范围及原查询', (datasourceCate, source) => {
    const organizeFields = ['trace.id', '服务 名', 'x&y+z,a'];
    const range = { start: 'now-1h', end: 'now' };
    const query = { ...source, query: 'error', range, organizeFields, logMode: 'table' };
    const url = queryString.parse(getLocationSearchByFormValues({ datasourceCate, datasourceValue: 9, query }));
    expect(url).toMatchObject({ log_mode: 'table', organize_fields: organizeFields });
    expect(getFormValuesBySearchParams(url)).toMatchObject({ datasourceCate, datasourceValue: 9, query: { range, query: 'error', logMode: 'table', organizeFields } });
    if (source.mode) expect(url.mode).toBe(source.mode);
    if (source.vizType) expect(url.vizType).toBe(source.vizType);
  });
  it.each(['origin', 'table', 'clustering'])('解析和分享 %s，空列表省略字段参数', (logMode) => {
    const values = getFormValuesBySearchParams({ ...base, log_mode: logMode });
    expect(values?.query).toMatchObject({ logMode, organizeFields: [] });
    const params = queryString.parse(getLocationSearchByFormValues(values!));
    expect(params.log_mode).toBe(logMode);
    expect(params).not.toHaveProperty('organize_fields');
  });
  it('空值清空列，非法或重复格式不会覆盖展示偏好', () => {
    expect(getFormValuesBySearchParams({ ...base, organize_fields: '', log_mode: 'other' })?.query).toEqual(expect.objectContaining({ organizeFields: [] }));
    const values = getFormValuesBySearchParams({ ...base, log_mode: ['origin', 'table'], organize_fields: ['host', '', null, 'msg'] });
    expect(values?.query).not.toHaveProperty('logMode');
    expect(values?.query.organizeFields).toEqual(['host', 'msg']);
  });
  it.each<Record<string, string | string[]>>([{}, { log_mode: 'unknown' }, { log_mode: ['origin', 'table'] }])('没有有效展示参数时不生成清空选列的指令 %p', (params) => {
    const values = getFormValuesBySearchParams({ ...base, ...params });
    expect(values?.query).not.toHaveProperty('organizeFields');
    expect(values?.query).not.toHaveProperty('logMode');
    const url = queryString.parse(getLocationSearchByFormValues(values!));
    expect(url).not.toHaveProperty('organize_fields');
    expect(url).not.toHaveProperty('log_mode');
  });
  it('无展示格式的表格用显式空值分享全部字段', () => {
    const params = { ...base, syntax: 'sql', sqlVizType: 'table', organize_fields: '' };
    const values = getFormValuesBySearchParams(params);
    expect(values?.query.organizeFields).toEqual([]);
    const url = queryString.parse(getLocationSearchByFormValues(values!));
    expect(url.organize_fields).toBe('');
    expect(url).not.toHaveProperty('log_mode');
  });
  it.each<Record<string, string>>([
    {},
    { data_source_name: 'loki' },
    { data_source_id: '12' },
    { data_source_id: 'abc', data_source_name: 'loki' },
    { data_source_id: '12', data_source_name: 'elasticsearch' },
  ])('不对不完整链接应用展示设置 %p', (params) => {
    expect(getFormValuesBySearchParams({ ...params, log_mode: 'table', organize_fields: 'host' })).toBeUndefined();
  });
});
