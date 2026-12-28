/** @jest-environment jsdom */
import React from 'react';
import { Form, Input, InputNumber, type FormInstance } from 'antd';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { buildSql } from '../../services';
import useDorisQueryWorkspace, { defaultBuilderValues } from '../useQueryWorkspace';
import Main from './index';

const onQueryEdit = jest.fn();
const executeQuery = jest.fn();
const mockBuilderRender = jest.fn();
let explorerForm: FormInstance;

jest.mock('@/App', () => ({ CommonStateContext: require('react').createContext({ hideUsageDocs: true, darkMode: false }) }));
jest.mock('@/utils', () => ({ copy2ClipBoard: jest.fn() }));
jest.mock('@/components/DocumentDrawer', () => ({ __esModule: true, default: () => null }));
jest.mock('@/utils/constant', () => ({ SIZE: 8, DatasourceCateEnum: { doris: 'doris' } }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('@fc-components/monaco-editor', () => ({ SqlMonacoPreview: ({ value }) => <pre>{value}</pre> }));
jest.mock('@/components/TimeRangePicker', () => ({ __esModule: true, default: () => null, parseRange: (range) => range }));
jest.mock('../../services', () => ({ buildSql: jest.fn() }));
jest.mock('../components/MainMoreOperations', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/SQLFormatButton', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/QueryBuilder', () => ({
  __esModule: true,
  default: ({ form, onChange }) => {
    mockBuilderRender();
    return (
      <Form form={form} component='div' initialValues={defaultBuilderValues} onValuesChange={onChange}>
        <Form.Item name='limit'>
          <InputNumber aria-label='builder limit' />
        </Form.Item>
      </Form>
    );
  },
}));
jest.mock('./Query', () => ({
  __esModule: true,
  default: ({ setExecuteLoading }) => (
    <button type='button' onClick={() => setExecuteLoading(true)}>
      start loading
    </button>
  ),
}));
jest.mock('@/pages/logExplorer/utils/useKeepMountedAfterFirstMeasure', () => ({ __esModule: true, default: () => true }));
jest.mock('./SQL/Table', () => ({
  __esModule: true,
  default: ({ onSwitchToTimeseries }) => (
    <button type='button' onClick={onSwitchToTimeseries}>
      show timeseries
    </button>
  ),
}));
jest.mock('./SQL/Timeseries', () => ({
  __esModule: true,
  default: ({ timeseriesKeys }) => (
    <>
      <Form.Item name={['query', 'keys', 'valueKey']}>
        <Input aria-label='selected value' />
      </Form.Item>
      <Form.Item name={['query', 'keys', 'labelKey']}>
        <Input aria-label='selected label' />
      </Form.Item>
      <output aria-label='timeseries options'>{JSON.stringify(timeseriesKeys)}</output>
    </>
  ),
}));
jest.mock('./Query/QueryInput', () => ({ __esModule: true, default: () => null }));
jest.mock('./SQL/QueryInput', () => ({
  __esModule: true,
  default: require('react').forwardRef((_props, _ref) => (
    <Form.Item name={['query', 'sql']}>
      <Input aria-label='SQL' />
    </Form.Item>
  )),
}));

function Fixture({ sqlVizType = 'timeseries' }) {
  const [form] = Form.useForm();
  explorerForm = form;
  const workspace = useDorisQueryWorkspace({ form, datasourceValue: 1, execute: async () => executeQuery(), onQueryEdit });
  return (
    <Form
      form={form}
      initialValues={{ query: { syntax: 'sql', sqlVizType, database: 'db', table: 'logs', time_field: 'ts', sql: 'SELECT original', range: { start: 1000, end: 2000 } } }}
    >
      <Main
        tabKey='one'
        datasourceValue={1}
        indexData={[]}
        organizeFields={[]}
        setOrganizeFields={() => {}}
        executeQuery={executeQuery}
        handleValueFilter={() => {}}
        setStackByField={() => {}}
        setDefaultSearchField={() => {}}
        onQueryEdit={onQueryEdit}
        noticeBanner={<Input aria-label='assistant draft' defaultValue='keep this conversation' />}
        workspace={workspace}
      />
    </Form>
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  (buildSql as jest.Mock).mockResolvedValue({ sql: 'SELECT generated', mode: 'table', value_key: [], label_key: [] });
});

it('allows SQL execution after leaving a query that is still loading', () => {
  render(<Fixture sqlVizType='table' />);
  fireEvent.click(screen.getByText('query.syntax.query'));
  fireEvent.click(screen.getByText('start loading'));
  expect(screen.getByText(/:execute$/).closest('button')).toHaveClass('ant-btn-loading');
  fireEvent.click(screen.getByText('query.syntax.sql'));
  fireEvent.click(screen.getByText('execute'));
  expect(executeQuery).toHaveBeenCalledTimes(1);
});

it('keeps the manual SQL and assistant conversation while switching to the inline builder and back', () => {
  const { container } = render(<Fixture />);
  const assist = screen.getByRole('switch', { name: 'query_workspace.assist' });
  expect(assist).not.toBeChecked();
  expect(screen.getByLabelText('SQL')).toBeVisible();
  expect(container.querySelector('[data-log-query-main]')).toBeInTheDocument();

  fireEvent.click(assist);
  expect(screen.getByLabelText('builder limit')).toBeVisible();
  expect(screen.getByLabelText('SQL')).not.toBeVisible();
  expect(screen.getByLabelText('assistant draft')).not.toBeVisible();
  expect(onQueryEdit).toHaveBeenCalled();

  fireEvent.click(assist);
  expect(screen.getByLabelText('SQL')).toHaveValue('SELECT original');
  expect(screen.getByLabelText('assistant draft')).toBeVisible();
  expect(screen.getByLabelText('assistant draft')).toHaveValue('keep this conversation');
  expect(buildSql).not.toHaveBeenCalled();
  expect(executeQuery).not.toHaveBeenCalled();
});

it('updates suggestions while typing without selecting fields, replacing manual choices or running a query', () => {
  render(<Fixture />);
  const editor = screen.getByLabelText('SQL');
  mockBuilderRender.mockClear();
  fireEvent.change(editor, { target: { value: 'SELECT COUNT(*) AS cnt, host FROM logs GROUP BY host' } });
  expect(screen.getByLabelText('timeseries options')).toHaveTextContent('{"value":["cnt"],"label":["host"]}');
  expect(mockBuilderRender).not.toHaveBeenCalled();
  expect(screen.getByLabelText('selected value')).toHaveValue('');
  expect(screen.getByLabelText('selected label')).toHaveValue('');
  fireEvent.change(screen.getByLabelText('selected value'), { target: { value: 'myValue' } });
  fireEvent.change(screen.getByLabelText('selected label'), { target: { value: 'myLabel' } });
  fireEvent.change(editor, { target: { value: 'SELECT SUM(bytes) AS total, service FROM logs GROUP BY service' } });
  expect(screen.getByLabelText('timeseries options')).toHaveTextContent('{"value":["total"],"label":["service"]}');
  expect(screen.getByLabelText('selected value')).toHaveValue('myValue');
  expect(screen.getByLabelText('selected label')).toHaveValue('myLabel');
  expect(executeQuery).not.toHaveBeenCalled();
  expect(buildSql).not.toHaveBeenCalled();
});

it('preserves an empty label when a saved timeseries view replaces the table', () => {
  render(<Fixture sqlVizType='table' />);
  const keys = { valueKey: ['cnt'], labelKey: [] };
  act(() => {
    explorerForm.resetFields(['refreshFlag', 'query']);
    explorerForm.setFieldsValue({ query: { syntax: 'sql', sqlVizType: 'timeseries', sql: 'SELECT COUNT(*) AS cnt, host FROM logs GROUP BY host', keys } });
  });
  expect(screen.getByLabelText('timeseries options')).toHaveTextContent('{"value":["cnt"],"label":["host"]}');
  expect(explorerForm.getFieldValue(['query', 'keys'])).toEqual(keys);
  expect(executeQuery).not.toHaveBeenCalled();
});

it('does not change restored keys when a timeseries query is reloaded with a refresh flag', () => {
  render(<Fixture sqlVizType='table' />);
  const keys = { valueKey: ['avg_duration'], labelKey: [] };
  act(() => {
    explorerForm.setFieldsValue({
      refreshFlag: 'restore',
      query: { sqlVizType: 'timeseries', sql: 'SELECT COUNT(*) AS cnt, AVG(duration) AS avg_duration, host FROM logs GROUP BY host', keys },
    });
  });
  expect(screen.getByLabelText('timeseries options')).toHaveTextContent('{"value":["cnt","avg_duration"],"label":["host"]}');
  expect(explorerForm.getFieldValue(['query', 'keys'])).toEqual(keys);
  expect(explorerForm.getFieldValue('refreshFlag')).toBe('restore');
});

it('keeps all Builder keys when explicitly switching to timeseries', async () => {
  const sql = 'SELECT generated';
  const valueKey = ['cnt', 'avg_duration'];
  const labelKey = ['host', 'service'];
  (buildSql as jest.Mock).mockResolvedValueOnce({ sql, mode: 'table', value_key: valueKey, label_key: labelKey });
  render(<Fixture sqlVizType='table' />);
  fireEvent.click(screen.getByRole('switch', { name: 'query_workspace.assist' }));
  fireEvent.click(screen.getByRole('button', { name: /query_workspace.convert/ }));
  await waitFor(() => expect(screen.getByText(sql)).toBeVisible());
  fireEvent.click(screen.getByText('show timeseries'));
  expect(explorerForm.getFieldValue(['query', 'keys'])).toEqual({ valueKey, labelKey });
  expect(screen.getByLabelText('timeseries options')).toHaveTextContent('{"value":["cnt","avg_duration"],"label":["host","service"]}');
  expect(executeQuery).not.toHaveBeenCalled();
});

it.each([
  { existing: { valueKey: ['host'] }, expected: { valueKey: ['host'], labelKey: ['service'] } },
  { existing: { labelKey: ['cnt'] }, expected: { valueKey: ['total'], labelKey: ['cnt'] } },
])('skips fields already selected for the other role when filling defaults for $existing', ({ existing, expected }) => {
  render(<Fixture sqlVizType='table' />);
  act(() => explorerForm.setFieldsValue({ query: { sql: 'SELECT COUNT(*) AS cnt, SUM(bytes) AS total, host, service FROM logs GROUP BY host, service', keys: existing } }));
  fireEvent.click(screen.getByText('show timeseries'));
  expect(explorerForm.getFieldValue(['query', 'keys'])).toEqual(expected);
});

it.each([
  {
    scenario: 'keeps a manually selected value field that the new SQL still returns',
    sql: 'SELECT SUM(bytes) AS total, AVG(duration) AS avg_duration, service FROM logs GROUP BY service',
    expectedValue: 'avg_duration',
  },
  {
    scenario: 'replaces a manually selected value field that the new SQL no longer returns',
    sql: 'SELECT SUM(bytes) AS total, service FROM logs GROUP BY service',
    expectedValue: 'total',
  },
])('$scenario when explicitly switching to timeseries', ({ sql, expectedValue }) => {
  render(<Fixture sqlVizType='table' />);
  act(() => explorerForm.setFieldsValue({ datasourceCate: 'doris' }));
  const editor = screen.getByLabelText('SQL');
  mockBuilderRender.mockClear();
  fireEvent.change(editor, { target: { value: 'SELECT COUNT(*) AS cnt, AVG(duration) AS avg_duration, host, service FROM logs GROUP BY host, service' } });
  expect(mockBuilderRender).not.toHaveBeenCalled();
  expect(explorerForm.getFieldValue(['query', 'keys'])).toBeUndefined();

  fireEvent.click(screen.getByText('show timeseries'));
  expect(explorerForm.getFieldValue(['query', 'keys'])).toEqual({ valueKey: ['cnt'], labelKey: ['host'] });

  act(() => explorerForm.setFieldsValue({ query: { keys: { valueKey: ['avg_duration'], labelKey: [] } } }));
  fireEvent.change(editor, { target: { value: sql } });
  expect(explorerForm.getFieldValue(['query', 'keys'])).toEqual({ valueKey: ['avg_duration'], labelKey: [] });
  act(() => explorerForm.setFieldsValue({ query: { sqlVizType: 'table' } }));
  fireEvent.click(screen.getByText('show timeseries'));
  expect(explorerForm.getFieldValue(['query', 'keys'])).toEqual({ valueKey: [expectedValue], labelKey: ['service'] });
  expect(executeQuery).not.toHaveBeenCalled();
  expect(buildSql).not.toHaveBeenCalled();
});

it.each([
  ['SELECT COUNT(*) AS cnt FROM logs', 'cnt', ''],
  ['SELECT COUNT(DISTINCT user_id), host FROM logs GROUP BY host', '', 'host'],
  ['SELECT COUNT(DISTINCT user_id), SUM(bytes) AS total FROM logs', 'total', ''],
  ['SELECT host FROM logs GROUP BY host', '', 'host'],
  ['SELECT * FROM logs', '', ''],
])('only fills fields with candidates when switching views for %s', (sql, value, label) => {
  render(<Fixture sqlVizType='table' />);
  fireEvent.change(screen.getByLabelText('SQL'), { target: { value: sql } });
  fireEvent.click(screen.getByText('show timeseries'));
  expect(screen.getByLabelText('selected value')).toHaveValue(value);
  expect(screen.getByLabelText('selected label')).toHaveValue(label);
});

it('converts the inline form without querying, then continues editing the generated statement', async () => {
  render(<Fixture />);
  fireEvent.click(screen.getByRole('switch', { name: 'query_workspace.assist' }));
  fireEvent.change(screen.getByLabelText('builder limit'), { target: { value: '25' } });
  fireEvent.click(screen.getByRole('button', { name: /query_workspace.convert/ }));
  await waitFor(() => expect(screen.getByText('SELECT generated')).toBeVisible());
  expect(buildSql).toHaveBeenCalledWith(expect.objectContaining({ query: [expect.objectContaining({ limit: 25 })] }));
  expect(executeQuery).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: /query_workspace.continue/ }));
  expect(screen.getByLabelText('SQL')).toBeVisible();
  expect(screen.getByLabelText('SQL')).toHaveValue('SELECT generated');
  expect(screen.getByRole('switch', { name: 'query_workspace.assist' })).not.toBeChecked();
});
