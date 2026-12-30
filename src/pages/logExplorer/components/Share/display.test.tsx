/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { Form, type FormInstance } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import queryString from 'query-string';

import { copyToClipBoard } from '@/utils';
import { DEFAULT_OPTIONS, LOCALE_KEY } from '../../constants';
import { getLocalItems, setLocalItems } from '../../utils/getLocalItems';
import { getLocalActiveKey, setLocalActiveKey } from '../../utils/getLocalActiveKey';
import Explorer from '../../Explorer';
import { getOptionsFromLocalstorage, setOptionsToLocalstorage } from '@/plugins/loki/ExplorerNG/utils/optionsLocalstorage';
import { getOrganizeFieldsFromLocalstorage, setOrganizeFieldsToLocalstorage } from '@/plugins/elasticsearch/ExplorerNG/utils/organizeFieldsLocalstorage';
import { getOrganizeFieldsFromLocalstorage as getDorisFields } from '@/plugins/doris/ExplorerNG/utils/organizeFieldsLocalstorage';
import { getOrganizeFieldsFromLocalstorage as getCKFields } from '@/plugins/clickHouse/ExplorerNG/utils/organizeFieldsLocalstorage';
import { LOGS_OPTIONS_CACHE_KEY as lokiOptions } from '@/plugins/loki/ExplorerNG/constants';
import { LOGS_OPTIONS_CACHE_KEY as vlogsOptions } from '@/plugins/victorialogs/ExplorerNG/constants';
import { LOGS_OPTIONS_CACHE_KEY as esOptions } from '@/plugins/elasticsearch/constants';
import { NG_QUERY_LOGS_OPTIONS_CACHE_KEY as dorisOptions } from '@/plugins/doris/constants';
import { NG_QUERY_LOGS_OPTIONS_CACHE_KEY as ckOptions } from '@/plugins/clickHouse/constants';
import { restoreShareDisplay } from '../../utils/restoreShareDisplay';
import LogsViewer from '../LogsViewer';
import Share, { ShareLinkText } from './index';

jest.mock('@/App', () => ({ basePrefix: '/flashcat', CommonStateContext: require('react').createContext({ isPlus: false }) }));
jest.mock('@/components/IconFont', () => () => null);
jest.mock('@/components/AdvancedWrap/utils', () => ({ getGraphProByCate: () => false, getPrimaryTypeByCate: () => 'logging' }));
jest.mock('@/components/ViewSelect', () => () => null);
jest.mock('@/components/DatasourceSelect', () => ({}));
jest.mock('../../utils/datasourceAvailability', () => ({ isLogExplorerDatasourceCateSupported: () => true }));
jest.mock('../SideBar', () => ({}));
jest.mock('plus:/parcels/LogExplorer', () => () => null);
jest.mock('../../ExplorerContent', () => () => {
  const { Form } = require('antd');
  mockForm = Form.useFormInstance();
  return ['query', 'refreshFlag'].map((name) => (
    <Form.Item key={name} name={name} hidden>
      <div />
    </Form.Item>
  ));
});
jest.mock('../LogsViewer/components/HistogramChart', () => () => null);
jest.mock('../LogsViewer/components/OriginSettings', () => require('react').forwardRef(() => null));
jest.mock('../LogsViewer/Raw', () => () => null);
jest.mock('../LogsViewer/Table', () => () => null);
jest.mock('../LogsViewer/Clustering/Table', () => () => null);
jest.mock('../LogsViewer/Clustering/Histogram', () => () => null);
jest.mock('../LogsViewer/utils/usePinnedHistogram', () => () => {});
jest.mock('plus:/parcels/LogExplorer/displayCache', () => ({ __esModule: true, default: () => undefined }));
jest.mock('@/utils', () => ({ copyToClipBoard: jest.fn() }));
jest.mock('@/utils/constant', () => ({
  DatasourceCateEnum: {
    elasticsearch: 'elasticsearch',
    loki: 'loki',
    doris: 'doris',
    cloudwatchLogs: 'cloudwatchLogs',
    aliyunSLS: 'aliyunSLS',
    guance: 'guance',
    victorialogs: 'victorialogs',
    ck: 'ck',
    opensearch: 'opensearch',
  },
}));
jest.mock('@/components/TimeRangePicker', () => ({
  parseRange: (range: unknown) => range,
  isMathString: (value: unknown) => typeof value === 'string' && value.startsWith('now'),
}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const source = { data_source_name: 'loki', data_source_id: '9', mode: 'raw', query: 'error', start: 'now-1h', end: 'now' };
const storageKey = lokiOptions;
const values = { datasourceCate: 'loki', datasourceValue: 9, query: { mode: 'raw', query: 'error', range: { start: 'now-1h', end: 'now' } } };
let mockForm: FormInstance;

function openShare(params: queryString.ParsedQuery) {
  const item = getLocalItems(params).find((tab) => tab.sharedDisplay);
  render(
    <MemoryRouter>
      <Explorer
        active
        tabKey={item.key}
        sharedDisplay={item.sharedDisplay}
        defaultFormValuesControl={{ defaultFormValues: item.formValues, isInited: false, setIsInited: jest.fn() }}
      />
    </MemoryRouter>,
  );
  return mockForm;
}

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', { writable: true, value: () => ({ matches: false, addListener: () => {}, removeListener: () => {} }) });
});
afterEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
});

function Logs() {
  const [options, setOptions] = React.useState(() => getOptionsFromLocalstorage(storageKey));
  const updateOptions = (patch: Partial<typeof options>) => {
    const next = { ...options, ...patch };
    setOptions(next);
    setOptionsToLocalstorage(storageKey, next);
  };

  return (
    <>
      <LogsViewer hideHistogram loading={false} logs={[{ level: 'error' }]} fields={['level']} options={options} organizeFields={options.organizeFields} />
      <button type='button' onClick={() => updateOptions({ logMode: 'origin', organizeFields: ['level'] })}>
        change
      </button>
    </>
  );
}

it('合并链接中的格式和字段列，两个入口都分享当前值，用户修改后不会重放链接', () => {
  setOptionsToLocalstorage(storageKey, { ...DEFAULT_OPTIONS, lineBreak: 'true', organizeFields: ['old'] });
  const params = { ...source, log_mode: 'table', organize_fields: ['host', 'message'] };
  const tabs = getLocalItems(params);
  const selected = tabs.find((item) => item.key === getLocalActiveKey(params, tabs));
  restoreShareDisplay(selected.formValues, selected.sharedDisplay);
  const { getByRole, getByText } = render(
    <MemoryRouter initialEntries={['/log/explorer']}>
      <Form initialValues={selected.formValues}>
        {['datasourceCate', 'datasourceValue', 'query'].map((name) => (
          <Form.Item key={name} name={name} hidden>
            <div />
          </Form.Item>
        ))}
        <Share />
        <ShareLinkText hideText={false} />
        <Logs />
      </Form>
    </MemoryRouter>,
  );
  expect(getOptionsFromLocalstorage(storageKey)).toMatchObject({ logMode: 'table', organizeFields: ['host', 'message'], lineBreak: 'true' });
  // 另一个页签改了共享缓存。当前页签依然应该分享它实际显示的格式和列。
  setOptionsToLocalstorage(storageKey, { ...DEFAULT_OPTIONS, logMode: 'origin', organizeFields: ['other'] });
  fireEvent.click(getByRole('button', { name: 'share-alt' }));
  const copy = copyToClipBoard as jest.Mock;
  expect(copy.mock.calls[0][0]).toMatch(/^http:\/\/localhost\/flashcat\/log\/explorer\?/);
  expect(queryString.parseUrl(copy.mock.calls[0][0]).query).toMatchObject({ ...params, __execute__: 'true' });
  fireEvent.click(getByText('change'));
  fireEvent.click(getByText('share_btn'));
  expect(queryString.parseUrl(copy.mock.calls[1][0]).query).toMatchObject({ ...source, log_mode: 'origin', organize_fields: 'level' });
});

it('本地存储不可用时仍能选择链接页签和默认页签', () => {
  const fail = () => {
    throw new Error('storage unavailable');
  };
  const read = jest.spyOn(Storage.prototype, 'getItem').mockImplementation(fail);
  const write = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(fail);
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    const tabs = getLocalItems(source);
    const key = getLocalActiveKey(source, tabs);
    expect(tabs.find((tab) => tab.key === key).formValues.query.query).toBe('error');
    expect(getLocalActiveKey({}, tabs)).toBe(tabs[0].key);
    setLocalItems(tabs);
    setLocalActiveKey(key);
    expect(write).toHaveBeenCalledTimes(2);
    restoreShareDisplay(values, { logMode: 'table', organizeFields: [] });
    restoreShareDisplay({ datasourceCate: 'elasticsearch', datasourceValue: 12, query: { index: 'app' } }, { organizeFields: ['host'] });
    expect(write).toHaveBeenCalledTimes(3);
  } finally {
    read.mockRestore();
    write.mockRestore();
    warn.mockRestore();
  }
});

it('空缓存下命中默认页签时只更新页签，不改写传入的默认值', () => {
  const defaults = { datasourceCate: 'loki', datasourceValue: 9 };
  const tabs = getLocalItems({ data_source_name: 'loki', data_source_id: '9', start: 'now-1h', end: 'now' }, defaults);
  expect(tabs).toHaveLength(1);
  expect(tabs[0].formValues.query.range).toEqual({ start: 'now-1h', end: 'now' });
  expect(defaults).not.toHaveProperty('query');
});

it('旧链接保留已有页签和本地展示偏好，不写选列缓存', () => {
  const cached = { ...values, query: { ...values.query, organizeFields: ['stale'] } };
  setLocalItems([{ key: 'cached', formValues: cached }]);
  setOptionsToLocalstorage(storageKey, { ...DEFAULT_OPTIONS, logMode: 'table', organizeFields: ['old'] });
  const tabs = getLocalItems(source);
  expect(tabs).toHaveLength(1);
  expect(tabs[0]).toMatchObject({ key: 'cached', formValues: values });
  expect(tabs[0].formValues.query).not.toHaveProperty('organizeFields');
  expect(tabs[0]).not.toHaveProperty('sharedDisplay');
  const spy = jest.spyOn(Storage.prototype, 'setItem');
  try {
    expect(restoreShareDisplay(tabs[0].formValues, tabs[0].sharedDisplay)).toBeUndefined();
    expect(spy).not.toHaveBeenCalled();
  } finally {
    spy.mockRestore();
  }
  expect(getOptionsFromLocalstorage(storageKey)).toMatchObject({ logMode: 'table', organizeFields: ['old'] });
});

it.each([
  [{ log_mode: 'origin' }, 'origin', []],
  [{ organize_fields: '' }, 'table', []],
  [{ organize_fields: 'level' }, 'table', ['level']],
] as const)('命中缓存页签时恢复 %p，展示参数不参与查询匹配，也不在刷新时重放', (display, logMode, organizeFields) => {
  setLocalItems([{ key: 'cached', formValues: { ...values, query: { ...values.query, organizeFields: ['old'] } } }]);
  const tabs = getLocalItems({ ...source, ...display });
  expect(tabs).toHaveLength(1);
  expect(tabs[0]).toMatchObject({ key: 'cached', formValues: values });
  expect(tabs[0].formValues.query).not.toHaveProperty('organizeFields');
  setOptionsToLocalstorage(storageKey, { ...DEFAULT_OPTIONS, logMode: 'table', organizeFields: ['old'] });
  restoreShareDisplay(tabs[0].formValues, tabs[0].sharedDisplay);
  expect(getOptionsFromLocalstorage(storageKey)).toMatchObject({ logMode, organizeFields });
  setLocalItems(tabs);
  expect(JSON.parse(localStorage.getItem(LOCALE_KEY)!)[0]).not.toHaveProperty('sharedDisplay');
  expect(getLocalItems({ log_mode: 'origin', organize_fields: 'host' })[0].sharedDisplay).toBeUndefined();
});

it('切换页签产生的展示设置和空图表字段不导致重复打开相同的 Doris 查询', () => {
  const query = { syntax: 'query', database: 'app', table: 'logs', time_field: 'ts', query: 'error' };
  const cached = { datasourceCate: 'doris', datasourceValue: 7, query: { ...query, flattenDepth: 1, organizeFields: ['level'], range: { start: 'now-5m', end: 'now' } } };
  setLocalItems([
    { key: 'other', formValues: values },
    { key: 'logs', formValues: cached },
  ]);
  const params = { ...query, data_source_name: 'doris', data_source_id: '7', log_mode: 'table', start: 'now-2h', end: 'now' };
  const tabs = getLocalItems(params);
  expect(tabs).toHaveLength(2);
  expect(getLocalActiveKey(params, tabs)).toBe('logs');
  expect(tabs[0].formValues).toEqual(values);
  expect(tabs[1].formValues.query).toMatchObject({ ...query, flattenDepth: 1, range: { start: 'now-2h', end: 'now' } });
  expect(tabs[1].sharedDisplay).toMatchObject({ logMode: 'table', organizeFields: [] });
  expect(getLocalItems({ ...params, query: 'warn' })).toHaveLength(3);
});

const pattern = { data_source_name: 'elasticsearch', data_source_id: '12', mode: 'index-patterns', index_pattern: '9', organize_fields: ['a', 'b'] };

it.each(['elasticsearch', 'opensearch'])('%s 重开同一索引模式复用页签，重新解析索引，不合并其他查询', (data_source_name) => {
  const params = { ...pattern, data_source_name };
  const { formValues } = getLocalItems(params).find((item) => item.sharedDisplay);
  Object.assign(formValues.query, { index: 'old', date_field: 'ts', cross_cluster_enabled: 1, allow_hide_system_indices: true, range: values.query.range });
  setLocalItems([{ key: 'cached', formValues }]);
  const tabs = getLocalItems(params);
  expect(tabs).toHaveLength(1);
  expect(getLocalActiveKey(params, tabs)).toBe('cached');
  expect(tabs[0].formValues.query.index).toBeUndefined();
  expect(tabs[0].formValues.query.range).toEqual(values.query.range);
  const changes: queryString.ParsedQuery[] = [{ index_pattern: '10' }, { query: 'warn' }, { filters: '[{"field":"host"}]' }, { syntax: 'sql', sql: 'SELECT 1' }];
  for (const change of changes) {
    expect(getLocalItems({ ...params, ...change })).toHaveLength(2);
  }
});

it('ES 索引模式等待索引名，再一次性写列缓存；不支持聚类时回退到原始', () => {
  setOptionsToLocalstorage(esOptions, { ...DEFAULT_OPTIONS, logMode: 'table' });
  const form = openShare({ ...pattern, log_mode: 'clustering' });
  expect(getOptionsFromLocalstorage(esOptions).logMode).toBe('origin');
  act(() => form.setFieldsValue({ query: { index: 'app' } }));
  expect(form.getFieldValue('initialIndexFields')).toBeUndefined();
  const key = { datasourceValue: 12, index: 'app' };
  expect(getOrganizeFieldsFromLocalstorage(key)).toEqual(['a', 'b']);
  setOrganizeFieldsToLocalstorage(key, ['new']);
  act(() => form.setFieldsValue({ query: { index: 'other' } }));
  act(() => form.setFieldsValue({ query: { index: 'app' } }));
  expect(getOrganizeFieldsFromLocalstorage(key)).toEqual(['new']);
});

it.each([{ mode: 'indices' }, { mode: 'index-patterns', index_pattern: 10 }])('索引解析前切换到 %p 不覆盖其他索引的列', (query) => {
  const key = { datasourceValue: 12, index: 'other' };
  setOrganizeFieldsToLocalstorage(key, ['original']);
  const form = openShare({ ...pattern, organize_fields: '' });
  act(() => form.setFieldsValue({ query }));
  expect(form.getFieldValue('initialIndexFields')).toBeUndefined();
  act(() => form.setFieldsValue({ query: { index: 'other' } }));
  expect(getOrganizeFieldsFromLocalstorage(key)).toEqual(['original']);
});

it('OpenSearch 复用 ES 的展示格式和索引选列缓存', () => {
  restoreShareDisplay({ datasourceCate: 'opensearch', datasourceValue: 12, query: { index: 'app' } }, { logMode: 'table', organizeFields: ['host'] });
  expect(getOptionsFromLocalstorage(esOptions).logMode).toBe('table');
  expect(getOrganizeFieldsFromLocalstorage({ datasourceValue: 12, index: 'app' })).toEqual(['host']);
});

it.each([
  { datasourceCate: 'doris', key: dorisOptions, read: getDorisFields, mode: 'clustering' },
  { datasourceCate: 'ck', key: ckOptions, read: getCKFields, mode: 'origin' },
])('$datasourceCate 仅在库名和表名完整时写入该表的选列', ({ datasourceCate, key, read, mode }) => {
  const target = { datasourceValue: 7, database: 'app', table: 'logs' };
  const display = { logMode: 'clustering' as const, organizeFields: ['message', 'host'] };
  setOptionsToLocalstorage(key, { ...DEFAULT_OPTIONS, logMode: 'table' });
  for (const query of [{ database: 'app' }, { table: 'logs' }, { database: 'app', table: '' }]) {
    restoreShareDisplay({ datasourceCate, datasourceValue: 7, query }, display);
  }
  expect(localStorage.length).toBe(1);
  expect(getOptionsFromLocalstorage(key).logMode).toBe(mode);
  const query = { database: 'app', table: 'logs' };
  restoreShareDisplay({ datasourceCate, datasourceValue: 7, query }, display);
  expect(read(target)).toEqual(display.organizeFields);
  expect(read({ ...target, table: 'other' })).toEqual([]);
  restoreShareDisplay({ datasourceCate, datasourceValue: 7, query }, { organizeFields: [] });
  expect(read(target)).toEqual([]);
  expect(getOptionsFromLocalstorage(key).logMode).toBe(mode);
});

it.each([
  { datasourceCate: 'loki', key: lokiOptions },
  { datasourceCate: 'victorialogs', key: vlogsOptions },
])('$datasourceCate 在原有 options 中合并展示设置并保留其他偏好', ({ datasourceCate, key }) => {
  const values = { datasourceCate, datasourceValue: 7, query: { mode: 'raw' } };
  setOptionsToLocalstorage(key, { ...DEFAULT_OPTIONS, lineBreak: 'true' });
  restoreShareDisplay(values, { logMode: 'table', organizeFields: ['host'] });
  expect(getOptionsFromLocalstorage(key)).toMatchObject({ logMode: 'table', organizeFields: ['host'], lineBreak: 'true' });
  restoreShareDisplay(values, { organizeFields: [] });
  expect(getOptionsFromLocalstorage(key)).toMatchObject({ logMode: 'table', organizeFields: [], lineBreak: 'true' });
});

it.each(['loki', 'victorialogs'])('%s 指标查询不保留分享列，也不写原始日志缓存', (datasourceCate) => {
  for (const vizType of [undefined, 'timeseries', 'table']) {
    const values = { datasourceCate, datasourceValue: 7, query: { mode: 'metric', vizType } };
    expect(restoreShareDisplay(values, { logMode: 'table', organizeFields: ['host'] }, 'first')).toBeUndefined();
  }
  expect(localStorage.length).toBe(0);
});

it('Doris 只恢复格式与选列，不修改聚类字段和其他偏好', () => {
  localStorage.setItem('log_clustering_field__applogs', '["msg"]');
  setOptionsToLocalstorage(dorisOptions, { ...DEFAULT_OPTIONS, lineBreak: 'true' });
  restoreShareDisplay({ datasourceCate: 'doris', datasourceValue: 7, query: { database: 'app', table: 'logs' } }, { logMode: 'clustering', organizeFields: ['host'] });
  expect(getOptionsFromLocalstorage(dorisOptions)).toMatchObject({ logMode: 'clustering', lineBreak: 'true' });
  expect(localStorage.getItem('log_clustering_field__applogs')).toBe('["msg"]');
  expect(localStorage.getItem('doris-query-logs-organize-fields@7@app@logs')).toBe('["host"]');
});

it.each([{ fields: undefined }, { fields: '' }, { fields: ['host', 'message'] }])('按打开的 ES 索引更新列缓存，保留其他索引和实例 $fields', ({ fields }) => {
  const target = { datasourceValue: 12, index: 'app' };
  const others = [
    { ...target, index: 'audit' },
    { ...target, datasourceValue: 13 },
  ];
  for (const key of [target, ...others]) setOrganizeFieldsToLocalstorage(key, ['level']);
  const params = queryString.parse(queryString.stringify({ data_source_name: 'elasticsearch', data_source_id: '12', index: 'app', organize_fields: fields }));
  const tabs = getLocalItems(params);
  const selected = tabs.find((item) => item.key === getLocalActiveKey(params, tabs));
  setOptionsToLocalstorage(esOptions, { ...DEFAULT_OPTIONS, logMode: 'table' });
  restoreShareDisplay(selected.formValues, selected.sharedDisplay);
  expect(getOrganizeFieldsFromLocalstorage(target)).toEqual(fields === undefined ? ['level'] : fields || []);
  others.forEach((key) => expect(getOrganizeFieldsFromLocalstorage(key)).toEqual(['level']));
  expect(getOptionsFromLocalstorage(esOptions).logMode).toBe('table');
});

it('ES 解析索引后仅给同一条 SQL 的自动重查保留选列', () => {
  const form = openShare({ ...pattern, syntax: 'sql', sql: 'SELECT a, b FROM logs' });
  act(() => form.setFieldsValue({ query: { index: 'logs' } }));
  act(() => form.setFieldsValue({ refreshFlag: 'resolved' }));
  expect(form.getFieldValue('initialTableFields')).toEqual({ refreshFlag: 'resolved', fields: ['a', 'b'] });
  act(() => form.setFieldsValue({ refreshFlag: 'next' }));
  expect(form.getFieldValue('initialTableFields')).toBeUndefined();
});

it('ES 解析索引期间修改 SQL 后不使用分享列', () => {
  const form = openShare({ ...pattern, syntax: 'sql', sql: 'SELECT a FROM logs' });
  act(() => form.setFieldsValue({ query: { index: 'logs', sql: 'SELECT b FROM logs' }, refreshFlag: 'next' }));
  expect(form.getFieldValue('initialTableFields')).toBeUndefined();
});

it.each([
  { data_source_name: 'doris', syntax: 'sql', sql: 'SELECT a FROM logs' },
  { data_source_name: 'aliyunSLS', project: 'project', logstore: 'logs', mode: 'metric' },
])('$data_source_name 首次查询无表格结果时不将分享列留给后续查询', (query) => {
  const form = openShare(queryString.parse(queryString.stringify({ ...query, data_source_id: '7', organize_fields: 'a' })));
  expect(form.getFieldValue('initialTableFields')).toEqual({ refreshFlag: form.getFieldValue('refreshFlag'), fields: ['a'] });
  act(() => form.setFieldsValue({ refreshFlag: 'next' }));
  expect(form.getFieldValue('initialTableFields')).toBeUndefined();
});

it.each([
  { syntax: 'sql', sqlVizType: 'timeseries' },
  { mode: 'metric', submode: 'timeSeries' },
])('图表查询 %p 不留待恢复的选列', (query) => {
  expect(restoreShareDisplay({ ...values, query }, { organizeFields: ['old'] }, 'first')).toBeUndefined();
});

it.each([
  { data_source_name: 'doris', syntax: 'sql', sqlVizType: 'table', sql: 'SELECT * FROM logs' },
  { data_source_name: 'aliyunSLS', project: 'project', logstore: 'logs', mode: 'metric', submode: 'table' },
])('保留 $data_source_name 的图表类型，只对目标表格应用字段列', (query) => {
  const params = queryString.parse(queryString.stringify({ ...query, data_source_id: '7', log_mode: 'clustering', organize_fields: 'host' }));
  const tabs = getLocalItems(params);
  const selected = tabs.find((item) => item.key === getLocalActiveKey(params, tabs));
  const setOrganizeFields = jest.fn();
  const initial = restoreShareDisplay(selected.formValues, selected.sharedDisplay, 'first');
  const form = React.createRef<FormInstance>();
  const table = (fields: string[]) => (
    <MemoryRouter>
      <Form ref={form} initialValues={{ ...selected.formValues, ...initial, refreshFlag: 'first' }}>
        {['datasourceCate', 'datasourceValue', 'query'].map((name) => (
          <Form.Item key={name} name={name} hidden>
            <div />
          </Form.Item>
        ))}
        <Share />
        <LogsViewer
          hideHistogram
          loading={false}
          logs={[{ host: 'test' }]}
          fields={['host']}
          showLogMode={false}
          options={{ ...DEFAULT_OPTIONS, logMode: 'table' }}
          organizeFields={fields}
          setOrganizeFields={setOrganizeFields}
        />
      </Form>
    </MemoryRouter>
  );
  const { rerender, getByRole } = render(table([]));
  rerender(table(['host']));
  expect(setOrganizeFields).toHaveBeenCalledTimes(1);
  expect(setOrganizeFields).toHaveBeenCalledWith(['host']);
  expect(form.current!.getFieldValue('initialTableFields')).toBeUndefined();
  expect(form.current!.getFieldsValue()).toEqual(selected.formValues);
  fireEvent.click(getByRole('button', { name: 'share-alt' }));
  const copy = copyToClipBoard as jest.Mock;
  expect(queryString.parseUrl(copy.mock.calls[0][0]).query.organize_fields).toBe('host');
  rerender(table([]));
  fireEvent.click(getByRole('button', { name: 'share-alt' }));
  const all = queryString.parseUrl(copy.mock.calls[1][0]).query;
  expect(all).not.toHaveProperty('log_mode');
  expect(all.organize_fields).toBe('');
  expect(setOrganizeFields).toHaveBeenCalledTimes(1);
  expect(selected.formValues.query).toMatchObject(query.data_source_name === 'doris' ? { sqlVizType: 'table' } : { mode: 'metric', submode: 'table' });
});

it('没有日志行时两个入口都不分享展示参数，忽略表单和缓存中的旧值', () => {
  const stale = { logMode: 'table' as const, organizeFields: ['stale'] };
  setOptionsToLocalstorage(storageKey, { ...DEFAULT_OPTIONS, ...stale });
  const page = (rows?: { message: string }[]) => (
    <MemoryRouter initialEntries={['/log/explorer']}>
      <Form initialValues={{ ...values, query: { ...values.query, ...stale } }}>
        {['datasourceCate', 'datasourceValue', 'query'].map((name) => (
          <Form.Item key={name} name={name} hidden>
            <div />
          </Form.Item>
        ))}
        <Share />
        <ShareLinkText hideText={false} />
        {rows && (
          <LogsViewer logs={rows} histogram={[{ metric: 'total', data: [[1, 2]] }]} loading={false} fields={['message']} options={DEFAULT_OPTIONS} organizeFields={['message']} />
        )}
      </Form>
    </MemoryRouter>
  );
  const { rerender, getByRole, getByText } = render(page());
  const copy = copyToClipBoard as jest.Mock;
  function checkQueryOnly() {
    fireEvent.click(getByRole('button', { name: 'share-alt' }));
    fireEvent.click(getByText('share_btn'));
    for (const [url] of copy.mock.calls.slice(-2)) {
      expect(queryString.parseUrl(url).query).toEqual({ ...source, __execute__: 'true' });
    }
  }
  checkQueryOnly();
  rerender(page([{ message: 'test' }]));
  fireEvent.click(getByText('share_btn'));
  expect(queryString.parseUrl(copy.mock.calls[copy.mock.calls.length - 1][0]).query).toMatchObject({ log_mode: 'origin', organize_fields: 'message' });
  rerender(page([]));
  checkQueryOnly();
  rerender(page([{ message: 'test' }]));
  rerender(page());
  checkQueryOnly();
});
