/** @jest-environment jsdom */

import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ConfigProvider, Form, Input } from 'antd';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';

jest.mock('@/App', () => {
  const React = jest.requireActual('react');
  return {
    CommonStateContext: React.createContext({
      datasourceList: [{ id: 1, name: 'test', plugin_type: 'gcm' }],
      datasourceCateOptions: [],
      darkMode: false,
    }),
  };
});
jest.mock('@/utils/constant', () => ({
  DatasourceCateEnum: { prometheus: 'prometheus', elasticsearch: 'elasticsearch', mysql: 'mysql', doris: 'doris', gcm: 'gcm' },
  IS_PLUS: true,
}));
jest.mock('@/components/TimeRangePicker', () => ({
  parseRange: () => ({ start: new Date('2026-01-01'), end: new Date('2026-01-02') }),
}));
jest.mock('@/pages/dashboard/utils', () => ({ getDefaultStepByTime: () => 60 }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en_US' } }),
  Trans: ({ i18nKey }: { i18nKey: string }) => <span>{i18nKey}</span>,
}));
jest.mock('plus:/parcels/Dashboard/variablePlugins', () => jest.requireActual('@/plus/parcels/Dashboard/variablePlugins'), { virtual: true });
// 只隔离外部查询与无关编辑器；保留真实的 Form、Select、Modal、Table、状态和依赖管理。
jest.mock('array-move', () => ({ arrayMoveImmutable: (items: unknown[]) => items }));
jest.mock('../datasource', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/components/DatasourceSelect', () => ({ DatasourceSelectV3: () => null }));
jest.mock('@/services/targets', () => ({ getMonObjectList: jest.fn() }));
jest.mock('@/components/DocumentDrawer', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../EditModal/Querybuilder', () => ({
  __esModule: true,
  default: () => (
    <Form.Item name='definition' hidden>
      <Input />
    </Form.Item>
  ),
}));
jest.mock('../Variable/Constant', () => () => null);
jest.mock('../Variable/Datasource', () => () => null);
jest.mock('../Variable/DatasourceIdentifier', () => () => null);
jest.mock('../Variable/HostIdent', () => () => null);
jest.mock('../Variable/Textbox', () => () => null);

import Main from '../Main';
import EditModal from '../EditModal';
import QueryEditor from '../EditModal/Variable/Query';
import datasource from '../datasource';
import { DashboardRuntimeProvider } from '../../globalState';
import { dashboardTestRuntimeStore } from '@/test/dashboardRuntime';
import replaceTemplateVariables from '../utils/replaceTemplateVariables';
import initializeVariablesValue from '../utils/initializeVariablesValue';
import type { IVariable } from '../types';
import processLegacyQueryOptions from '../../VariableConfig/processQueryOptions';
import LegacyDisplayItem from '../../VariableConfig/DisplayItem';
import type { IVariable as LegacyVariable } from '../../VariableConfig/definition';

const { getGlobalState, setGlobalState } = dashboardTestRuntimeStore;

const queryMock = datasource as jest.MockedFunction<typeof datasource>;
const projects = [
  { label: 'Production', value: 'project-1' },
  { label: 'Development', value: 'project-2' },
];
const projectVariable = (partial: Partial<IVariable> = {}): IVariable => ({
  name: 'project',
  type: 'query',
  definition: '',
  datasource: { cate: 'gcm', value: 1 },
  ...partial,
});
const serversVariable = (): IVariable => ({
  name: 'servers',
  type: 'custom',
  definition: "web-01,db'o1,api.02",
  datasource: { cate: 'custom' },
  multi: true,
  value: ['web-01'],
});

function mountRuntime(variables: IVariable[], fixed?: boolean, fixedVariableNames?: Set<string>) {
  act(() => setGlobalState('variablesWithOptions', variables));
  const history = createMemoryHistory({ initialEntries: ['/dashboard?keep=1'] });
  const view = render(
    <ConfigProvider virtual={false}>
      <DashboardRuntimeProvider store={dashboardTestRuntimeStore}>
        <Router history={history}>
          <Main fixedVariableNames={fixedVariableNames} variableValueFixed={fixed!} loading={false} />
        </Router>
      </DashboardRuntimeProvider>
    </ConfigProvider>,
  );
  return { ...view, history };
}

async function selectOption(label: string, index = 0) {
  fireEvent.mouseDown(screen.getAllByRole('combobox')[index]);
  // rc-select 14 的 role=option 是只读辅助节点；点击真实选项内容触发选择。
  const option = await screen.findByText(label, { selector: '.ant-select-item-option-content' });
  await act(async () => {
    fireEvent.click(option);
  });
}

function state(name = 'project') {
  return getGlobalState('variablesWithOptions').find((item) => item.name === name)!;
}

/** 使用测试运行时的显式变量调用插值函数，避免测试依赖已删除的生产单例。 */
function interpolate(value: string) {
  return replaceTemplateVariables(value, {
    variables: getGlobalState('variablesWithOptions'),
    range: getGlobalState('range'),
  });
}

beforeEach(() => {
  queryMock.mockReset();
  localStorage.clear();
  setGlobalState('variablesWithOptions', []);
  setGlobalState('variableExecution', { sessionId: 0, isExecuting: false, revision: 0 });
  setGlobalState('dashboardMeta', { ...getGlobalState('dashboardMeta'), dashboardId: '42' });
  setGlobalState('range', { start: 'now-1h', end: 'now' });
});
afterEach(async () => {
  // 让依赖链在卸载前完成当前微任务，避免异步更新泄漏到下一个用例。
  await act(async () => {
    await Promise.resolve();
  });
  cleanup();
});

test('query → real dropdown → selection → URL/cache → interpolation → reload', async () => {
  queryMock.mockResolvedValue(projects);
  const { history, unmount } = mountRuntime([projectVariable()]);
  await waitFor(() => expect(state().value).toBe('project-1'));
  expect(screen.getByText('Production')).toBeInTheDocument();
  await selectOption('Development');
  await waitFor(() => expect(history.location.search).toContain('project=project-2'));
  expect(history.location.search).toContain('keep=1');
  expect(localStorage.getItem('dashboard_v6_42_project')).toBe('project-2');
  expect(interpolate('project=${project}')).toBe('project=project-2');
  expect(state().options).toEqual(projects);
  unmount();
  const restored = initializeVariablesValue([projectVariable()], {}, { dashboardId: 42 }) as IVariable[];
  mountRuntime(restored);
  await waitFor(() => expect(screen.getByText('Development')).toBeInTheDocument());
  expect(state().value).toBe('project-2');
});

test('query variable stays loading until its datasource request completes', async () => {
  let resolveOptions!: (value: typeof projects) => void;
  queryMock.mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveOptions = resolve;
      }),
  );

  mountRuntime([projectVariable()]);

  await waitFor(() => expect(document.querySelector('.ant-select-loading')).toBeInTheDocument());
  await act(async () => {
    resolveOptions(projects);
  });
  await waitFor(() => expect(state().options).toEqual(projects));
  expect(document.querySelector('.ant-select-loading')).not.toBeInTheDocument();
});

test('a newer datasource validation failure clears loading left by an older request', async () => {
  let resolveOldRequest!: (value: typeof projects) => void;
  queryMock.mockImplementation(
    () =>
      new Promise((resolve) => {
        resolveOldRequest = resolve;
      }),
  );
  const errorSpy = jest.spyOn(console, 'error').mockImplementation();

  mountRuntime([projectVariable()]);
  await waitFor(() => expect(document.querySelector('.ant-select-loading')).toBeInTheDocument());

  act(() => setGlobalState('variablesWithOptions', [projectVariable({ datasource: undefined })]));
  await waitFor(() => expect(document.querySelector('.ant-select-loading')).not.toBeInTheDocument());

  await act(async () => {
    resolveOldRequest(projects);
  });
  errorSpy.mockRestore();
});

test('query variables forward unresolved placeholders and still load options', async () => {
  queryMock.mockResolvedValue(projects);
  const definition = 'label_replace(up{job="$job"}, "instance", "$1:28001", "pod_ip", "(.+)")';
  const filters = [{ service: '${service}', zone: '[[zone]]', formatted: '${missing:csv}' }];
  mountRuntime([projectVariable({ name: 'metric', datasource: { cate: 'prometheus', value: 1 }, definition, query: { filters } })]);
  await waitFor(() => expect(state('metric').options).toEqual(projects));
  expect(queryMock).toHaveBeenCalledWith(expect.objectContaining({ query: expect.objectContaining({ query: definition, filters }) }));
  expect(document.querySelector('.anticon-warning')).not.toBeInTheDocument();
});

test('SQL macros are passed to the datasource instead of being treated as missing variables', async () => {
  queryMock.mockResolvedValue(projects);
  mountRuntime([
    projectVariable({
      name: 'doris_var',
      definition:
        'SELECT service FROM logs WHERE $__timeFilter(timestamp) AND timestamp >= $__timeFrom() AND timestamp <= $__timeTo() GROUP BY $__timeGroup(timestamp, $__interval)',
      datasource: { cate: 'doris', value: 1 },
    }),
  ]);

  await waitFor(() => expect(queryMock).toHaveBeenCalled());
  expect(queryMock).toHaveBeenCalledWith(
    expect.objectContaining({
      query: expect.objectContaining({
        query: expect.stringContaining('$__timeFilter(timestamp)'),
      }),
    }),
  );
  expect(document.querySelector('.anticon-warning')).not.toBeInTheDocument();
});

test('formatted Doris references rerun dependent query variables and escape SQL values', async () => {
  queryMock.mockResolvedValue(projects);
  const sql = 'SELECT description FROM logs WHERE ${servers:sql_like_or:description}';
  mountRuntime([
    serversVariable(),
    projectVariable({
      name: 'doris_matches',
      datasource: { cate: 'doris', value: 1 },
      definition: sql,
      query: { query: sql, nested: { filter: '${servers:sql_like_and:logs.description}' } },
    }),
  ]);

  await waitFor(() => expect(queryMock).toHaveBeenCalledTimes(1));
  expect(queryMock).toHaveBeenLastCalledWith(
    expect.objectContaining({
      datasourceCate: 'doris',
      query: expect.objectContaining({
        query: "SELECT description FROM logs WHERE description LIKE '%web-01%'",
        nested: { filter: "logs.description LIKE '%web-01%'" },
      }),
    }),
  );

  await selectOption("db'o1", 0);
  fireEvent.blur(screen.getAllByRole('combobox')[0]);
  await waitFor(() => expect(queryMock).toHaveBeenCalledTimes(2));
  expect(state('servers').value).toEqual(['web-01', "db'o1"]);
  expect(queryMock).toHaveBeenLastCalledWith(
    expect.objectContaining({
      query: expect.objectContaining({
        query: "SELECT description FROM logs WHERE description LIKE '%web-01%' OR description LIKE '%db''o1%'",
        nested: { filter: "logs.description LIKE '%web-01%' AND logs.description LIKE '%db''o1%'" },
      }),
    }),
  );
});

test('real dependency chain receives the project value, not its display label', async () => {
  queryMock.mockImplementation(async ({ query }) => (query.project_id ? [{ label: `Metric for ${query.project_id}`, value: `metric/${query.project_id}` }] : projects));
  mountRuntime([projectVariable(), projectVariable({ name: 'metric', query: { project_id: '${project}' } })]);
  await waitFor(() => expect(state('metric').value).toBe('metric/project-1'));
  await selectOption('Development');
  await waitFor(() => expect(state('metric').value).toBe('metric/project-2'));
  expect(queryMock).toHaveBeenLastCalledWith(expect.objectContaining({ query: expect.objectContaining({ project_id: 'project-2' }) }));
  expect(screen.getByText('Metric for project-2')).toBeInTheDocument();
});

test('GCM metric type variables render the chart-panel option content and search metadata', async () => {
  const metricOption = {
    label: 'CPU utilization',
    value: 'compute.googleapis.com/instance/cpu/utilization',
    metricDescription: 'Fraction of allocated CPU currently in use.',
  };
  const otherMetricOption = {
    label: 'Network utilization',
    value: 'compute.googleapis.com/instance/network/utilization',
    metricDescription: 'Network throughput currently in use.',
  };
  queryMock.mockResolvedValue([metricOption, otherMetricOption]);
  mountRuntime([projectVariable({ name: 'metric', query: { query_type: 'metricTypes' } })]);

  await waitFor(() => expect(state('metric').options).toEqual([metricOption, otherMetricOption]));
  fireEvent.mouseDown(screen.getByRole('combobox'));
  expect(await screen.findByText(metricOption.label, { selector: '.ant-select-item-option-content .font-bold' })).toBeInTheDocument();
  expect(screen.getByText(metricOption.value, { selector: '.ant-select-item-option-content .italic' })).toBeInTheDocument();
  expect(screen.queryByText(metricOption.metricDescription)).not.toBeInTheDocument();
  expect(document.querySelector('.n9e-gcm-metric-dropdown')).toBeInTheDocument();

  fireEvent.change(screen.getByRole('combobox'), { target: { value: 'allocated CPU' } });
  await waitFor(() => {
    expect(screen.getByText(metricOption.label, { selector: '.ant-select-item-option-content .font-bold' })).toBeInTheDocument();
    expect(screen.queryByText(otherMetricOption.label, { selector: '.ant-select-item-option-content .font-bold' })).not.toBeInTheDocument();
  });
});

test('multiple selection and All persist values and interpolate values only', async () => {
  queryMock.mockResolvedValue(projects);
  const { history } = mountRuntime([projectVariable({ multi: true, allOption: true, value: ['project-1'] })]);
  await waitFor(() => expect(state().options).toEqual(projects));
  await selectOption('Development');
  fireEvent.blur(screen.getByRole('combobox'));
  await waitFor(() => expect(state().value).toEqual(['project-1', 'project-2']));
  expect(localStorage.getItem('dashboard_v6_42_project')).toBe('["project-1","project-2"]');
  expect(history.location.search).toContain('project=project-1');
  expect(history.location.search).toContain('project=project-2');
  expect(interpolate('${project}')).toBe('project-1,project-2');
  await selectOption('All');
  fireEvent.blur(screen.getByRole('combobox'));
  await waitFor(() => expect(state().value).toEqual(['all']));
  expect(localStorage.getItem('dashboard_v6_42_project')).toBe('["all"]');
  expect(interpolate('${project}')).toBe('project-1,project-2');
});

test('refresh preserves selection when only label changes, and falls back when value disappears', async () => {
  queryMock.mockResolvedValue(projects);
  mountRuntime([projectVariable({ value: 'project-2' })]);
  await waitFor(() => expect(state().options).toEqual(projects));
  queryMock.mockResolvedValue([{ label: 'Renamed development', value: 'project-2' }]);
  act(() => setGlobalState('range', { start: 'now-2h', end: 'now' }));
  await waitFor(() => expect(screen.getByText('Renamed development')).toBeInTheDocument());
  expect(state().value).toBe('project-2');
  queryMock.mockResolvedValue([{ label: 'Replacement', value: 'project-3' }]);
  act(() => setGlobalState('range', { start: 'now-3h', end: 'now' }));
  await waitFor(() => expect(state().value).toBe('project-3'));
  expect(screen.getByText('Replacement')).toBeInTheDocument();
});

test('a resource deep link keeps the named value without suppressing other variable defaults', async () => {
  queryMock.mockResolvedValue(projects);
  mountRuntime([projectVariable({ value: 'project-outside' }), projectVariable({ name: 'other' })], false, new Set(['project']));
  await waitFor(() => expect(getGlobalState('variablesWithOptions')[1].value).toBe('project-1'));
  await waitFor(() => expect(state().options).toEqual(projects));
  expect(state().value).toBe('project-outside');
});

test('fixed URL values survive an absent option', async () => {
  queryMock.mockResolvedValue(projects);
  mountRuntime([projectVariable({ value: 'project-outside' })], true);
  await waitFor(() => expect(state().options).toEqual(projects));
  expect(state().value).toBe('project-outside');
  expect(interpolate('${project}')).toBe('project-outside');
});

test('an explicitly cleared cached value stays empty after options load', async () => {
  localStorage.setItem('dashboard_v6_42_project', '');
  queryMock.mockResolvedValue(projects);
  const initialized = initializeVariablesValue([projectVariable({ defaultValue: 'project-2' })], {}, { dashboardId: 42 }) as IVariable[];

  mountRuntime(initialized);

  await waitFor(() => expect(state().options).toEqual(projects));
  expect(state().value).toBe('');
  expect(screen.queryByText('Development', { selector: '.ant-select-selection-item' })).not.toBeInTheDocument();
});

test('clearing a multi-value survives a range refresh', async () => {
  queryMock.mockResolvedValue(projects);
  mountRuntime([projectVariable({ multi: true, allOption: true, defaultValue: 'project-1' })]);
  await waitFor(() => expect(state().value).toBe('project-1'));

  const clearIcon = document.querySelector('.ant-select-clear');
  expect(clearIcon).not.toBeNull();
  fireEvent.mouseDown(clearIcon!);
  await waitFor(() => expect(state().value).toEqual([]));

  act(() => setGlobalState('range', { start: 'now-2h', end: 'now' }));
  await waitFor(() => expect(queryMock).toHaveBeenCalledTimes(2));
  expect(state().value).toEqual([]);
});

test('non-fixed stale cache value falls back to the first available option', async () => {
  localStorage.setItem('dashboard_v6_42_project', 'project-removed');
  queryMock.mockResolvedValue(projects);
  const initialized = initializeVariablesValue([projectVariable()], {}, { dashboardId: 42 }) as IVariable[];

  mountRuntime(initialized);

  await waitFor(() => expect(state().options).toEqual(projects));
  expect(state().value).toBe('project-1');
  expect(screen.getByText('Production')).toBeInTheDocument();
});

test('query failure then recovery clears stale options and restores display labels', async () => {
  queryMock.mockResolvedValue(projects);
  mountRuntime([projectVariable({ value: 'project-2' })]);
  await waitFor(() => expect(state().options).toEqual(projects));
  queryMock.mockRejectedValue(new Error('query unavailable'));
  act(() => setGlobalState('range', { start: 'now-2h', end: 'now' }));
  await waitFor(() => expect(state().options).toEqual([]));
  expect(state().value).toBe('project-2');
  queryMock.mockResolvedValue(projects);
  act(() => setGlobalState('range', { start: 'now-3h', end: 'now' }));
  await waitFor(() => expect(screen.getByText('Development')).toBeInTheDocument());
  expect(state().options).toEqual(projects);
});

function EditorHarness({ variable, variablesWithOptions = [] }: { variable: IVariable; variablesWithOptions?: IVariable[] }) {
  const [form] = Form.useForm();
  const footer = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => setReady(true), []);
  return (
    <>
      <div ref={footer} />
      <Form form={form} initialValues={variable}>
        <Form.Item name='name' hidden>
          <Input />
        </Form.Item>
        <Form.Item name={['datasource', 'value']} hidden>
          <Input />
        </Form.Item>
        {ready && <QueryEditor formatedReg={variable.reg || ''} datasourceVars={[]} variablesWithOptions={variablesWithOptions} footerExtraRef={footer} />}
      </Form>
    </>
  );
}

test('Doris query-variable editor exposes multi and All controls without a wildcard All value', () => {
  const variable = projectVariable({
    datasource: { cate: 'doris', value: 1 },
    multi: true,
    allOption: true,
    allValue: '',
  });

  render(
    <ConfigProvider virtual={false}>
      <DashboardRuntimeProvider store={dashboardTestRuntimeStore}>
        <EditorHarness variable={variable} />
      </DashboardRuntimeProvider>
    </ConfigProvider>,
  );

  expect(screen.getByText('var.multi')).toBeInTheDocument();
  expect(screen.getByText('var.allOption')).toBeInTheDocument();
  const allValueInput = screen.getByText('var.allValue').closest('.ant-form-item')?.querySelector('input');
  expect(allValueInput).toHaveAttribute('placeholder', '');
});

test('Doris variable preview interpolates SQL LIKE conditions before querying', async () => {
  queryMock.mockResolvedValue(projects);
  const sql = 'SELECT description FROM logs WHERE ${servers:sql_like_or:description}';
  const variable = projectVariable({
    name: 'doris_matches',
    datasource: { cate: 'doris', value: 1 },
    definition: sql,
  });

  render(
    <ConfigProvider virtual={false}>
      <DashboardRuntimeProvider store={dashboardTestRuntimeStore}>
        <EditorHarness variable={variable} variablesWithOptions={[serversVariable()]} />
      </DashboardRuntimeProvider>
    </ConfigProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.data_preview' }));

  await waitFor(() =>
    expect(queryMock).toHaveBeenCalledWith(
      expect.objectContaining({
        datasourceCate: 'doris',
        query: expect.objectContaining({ query: "SELECT description FROM logs WHERE description LIKE '%web-01%'" }),
      }),
    ),
  );
});

test.each([
  ['/project-/', projects],
  [
    '/project-(?<value>.*)/',
    [
      { label: 'Production', value: '1' },
      { label: 'Development', value: '2' },
    ],
  ],
] as const)('real editor preview and runtime agree for regex %s', async (reg, expected) => {
  queryMock.mockResolvedValue(projects);
  const variable = projectVariable({ reg });
  const view = render(
    <ConfigProvider virtual={false}>
      <DashboardRuntimeProvider store={dashboardTestRuntimeStore}>
        <EditorHarness variable={variable} />
      </DashboardRuntimeProvider>
    </ConfigProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.data_preview' }));
  const dialog = await screen.findByRole('dialog');
  await waitFor(() => expect(within(dialog).getByText('Development')).toBeInTheDocument());
  const rows = within(dialog)
    .getAllByRole('row')
    .filter((row) => row.hasAttribute('data-row-key'));
  expect(
    rows.map((row) =>
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ),
  ).toEqual(expected.map(({ label, value }) => [label, value]));
  expect(within(dialog).queryByText('[object Object]')).not.toBeInTheDocument();
  view.unmount();
  mountRuntime([variable]);
  await waitFor(() => expect(state().options).toEqual(expected));
  expect(state().value).toBe(expected[0].value);
});

test('legacy processing and real legacy dropdown preserve labels and emit actual values', async () => {
  const onChange = jest.fn();
  const options = processLegacyQueryOptions(projects, '/project-/');
  const expression = { ...projectVariable(), options } as LegacyVariable;
  render(
    <ConfigProvider virtual={false}>
      <LegacyDisplayItem expression={expression} value='project-1' onChange={onChange} />
    </ConfigProvider>,
  );
  expect(screen.getByText('Production')).toBeInTheDocument();
  await selectOption('Development');
  expect(onChange).toHaveBeenCalledWith('project-2');
});

test('preview failure can be retried and replaces the error with fresh label/value rows', async () => {
  queryMock.mockRejectedValueOnce(new Error('preview unavailable')).mockResolvedValue(projects);
  render(
    <ConfigProvider virtual={false}>
      <DashboardRuntimeProvider store={dashboardTestRuntimeStore}>
        <EditorHarness variable={projectVariable()} />
      </DashboardRuntimeProvider>
    </ConfigProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.data_preview' }));
  const dialog = await screen.findByRole('dialog');
  await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('preview unavailable'));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.data_preview' }));
  await waitFor(() => expect(within(dialog).getByText('Development')).toBeInTheDocument());
  expect(within(dialog).queryByRole('alert')).not.toBeInTheDocument();
  expect(queryMock).toHaveBeenCalledTimes(2);
});

test('mixed results render numeric values as strings and HTML labels as text; clear removes persisted selection', async () => {
  queryMock.mockResolvedValue([{ label: 'Zero', value: 0 }, 'plain', { label: '<b>Production</b>', value: 'project-1' }]);
  const { history } = mountRuntime([projectVariable()]);
  await waitFor(() => expect(state().value).toBe('0'));
  expect(screen.getByText('Zero')).toBeInTheDocument();
  await selectOption('<b>Production</b>');
  await waitFor(() => expect(state().value).toBe('project-1'));
  expect(screen.getByText('<b>Production</b>', { selector: '.ant-select-selection-item' }).tagName).toBe('SPAN');
  expect(document.querySelector('.ant-select-selection-item b')).toBeNull();
  const clearIcon = document.querySelector('.ant-select-clear');
  expect(clearIcon).not.toBeNull();
  fireEvent.mouseDown(clearIcon!);
  await waitFor(() => expect(state().value).toBe(''));
  expect(history.location.search).not.toContain('project=');
  expect(localStorage.getItem('dashboard_v6_42_project')).toBe('');
});

test('a stale response cannot replace a newer option label/value set', async () => {
  queryMock.mockResolvedValue(projects);
  mountRuntime([projectVariable()]);
  await waitFor(() => expect(state().options).toEqual(projects));
  let resolveOld!: (value: typeof projects) => void;
  queryMock.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        resolveOld = resolve;
      }),
  );
  act(() => setGlobalState('range', { start: 'now-2h', end: 'now' }));
  await waitFor(() => expect(queryMock).toHaveBeenCalledTimes(2));
  const latest = [{ label: 'Latest', value: 'project-new' }];
  queryMock.mockResolvedValue(latest);
  act(() => setGlobalState('range', { start: 'now-3h', end: 'now' }));
  await waitFor(() => expect(state().options).toEqual(latest));
  await act(async () => {
    resolveOld([{ label: 'Stale', value: 'project-old' }]);
  });
  expect(state().options).toEqual(latest);
  expect(state().value).toBe('project-new');
  expect(screen.getByText('Latest')).toBeInTheDocument();
  expect(screen.queryByText('Stale')).not.toBeInTheDocument();
});

test('an empty result produces no default option and no synthetic object string', async () => {
  queryMock.mockResolvedValue([]);
  mountRuntime([projectVariable()]);
  await waitFor(() => expect(state().options).toEqual([]));
  expect(state().value).toBeUndefined();
  fireEvent.mouseDown(screen.getByRole('combobox'));
  expect(screen.queryByText('[object Object]')).not.toBeInTheDocument();
  expect(document.querySelectorAll('.ant-select-item-option')).toHaveLength(0);
});

test.each(['query', 'custom'] as const)('%s 同次关闭 All 和 Multi 后保存重开不会恢复 All', async (type) => {
  const variable = projectVariable({ type, datasource: { cate: 'prometheus', value: 1 }, definition: '10,30', multi: true, allOption: true, allValue: '.*', value: ['30'] });
  act(() => setGlobalState('variablesWithOptions', [variable]));
  const onChange = jest.fn();
  const history = createMemoryHistory({ initialEntries: ['/dashboard'] });
  render(
    <ConfigProvider virtual={false}>
      <DashboardRuntimeProvider store={dashboardTestRuntimeStore}>
        <Router history={history}>
          <EditModal visible setVisible={jest.fn()} onChange={onChange} />
        </Router>
      </DashboardRuntimeProvider>
    </ConfigProvider>,
  );
  fireEvent.click(screen.getByText('project'));
  const all = await screen.findByRole('switch', { name: 'var.allOption' });
  expect(all).toHaveAttribute('aria-checked', 'true');
  fireEvent.click(all);
  fireEvent.click(screen.getByRole('switch', { name: 'var.multi' }));
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.save' }));
  await waitFor(() => expect(onChange).toHaveBeenCalledWith([expect.objectContaining({ multi: false, allOption: false, allValue: '.*' })]));
  fireEvent.click(screen.getByText('project'));
  expect(await screen.findByRole('switch', { name: 'var.multi' })).toHaveAttribute('aria-checked', 'false');
  fireEvent.click(screen.getByRole('switch', { name: 'var.multi' }));
  expect(await screen.findByRole('switch', { name: 'var.allOption' })).toHaveAttribute('aria-checked', 'false');
});

test('a VM instance query inherits only an unambiguous Prometheus link without mutating the imported board', () => {
  const source = { name: 'prom', type: 'datasource', definition: 'prometheus' } as IVariable;
  const instance = { name: 'instance', type: 'query', definition: 'label_values(vm_app_version, instance)', datasource: { cate: 'prometheus' } } as IVariable;
  const run = (vars: IVariable[], id?: string) => initializeVariablesValue(vars, { prom: id }, { dashboardId: 1, persistState: false })[0].datasource.value;
  expect(run([instance, source], '849')).toBe('${prom}');
  expect(instance.datasource.value).toBeUndefined();
  expect(run([instance, source])).toBeUndefined();
  expect(run([instance, source], '0')).toBeUndefined();
  expect(run([instance, source, { ...source, name: 'second' }], '849')).toBeUndefined();
  expect(run([instance, { ...source, definition: 'mysql' }], '849')).toBeUndefined();
  expect(run([{ ...instance, datasource: { ...instance.datasource, value: 7 } }, source], '849')).toBe(7);
});
