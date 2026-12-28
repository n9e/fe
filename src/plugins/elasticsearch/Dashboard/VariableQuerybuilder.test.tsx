/** @jest-environment jsdom */
import React from 'react';
import { Form } from 'antd';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'zh-CN' } }), Trans: () => null }));
jest.mock('@/App', () => ({ CommonStateContext: React.createContext({ darkMode: false, datasourceList: [] }) }));
jest.mock('@/components/DocumentDrawer', () => () => null);
// 插值工具只用到 parseRange；真实 TimeRangePicker 会引入 rc-picker 的 ESM 产物
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: (range: unknown) => range }));
// @/utils/constant 在源码里使用 import.meta，node 测试环境无法解析
jest.mock('@/utils/constant', () => ({
  IS_PLUS: false,
  IS_ENT: false,
  N9E_PATHNAME: 'n9e',
  SIZE: 8,
  FONT_FAMILY: '',
  DatasourceCateEnum: {
    prometheus: 'prometheus',
    elasticsearch: 'elasticsearch',
    opensearch: 'opensearch',
    ck: 'ck',
    mysql: 'mysql',
    pgsql: 'pgsql',
    doris: 'doris',
  },
}));
jest.mock('@/services/warning', () => ({ getIndices: jest.fn().mockResolvedValue([]) }));
jest.mock('@/pages/explorer/Elasticsearch/services', () => ({ getFullFields: jest.fn().mockResolvedValue({ fields: [] }) }));

import { getFullFields } from '@/pages/explorer/Elasticsearch/services';
import { getIndices } from '@/services/warning';
import type { IVariable } from '@/pages/dashboard/Variables/types';

import VariableQuerybuilder from './VariableQuerybuilder';

const getFullFieldsMock = getFullFields as jest.Mock;
const variables: IVariable[] = [{ name: 'datasource', type: 'datasource', definition: 'elasticsearch', datasource: { cate: 'elasticsearch' }, value: '3' }];
const legacyDefinition = '{"find":"terms","field":"host.keyword"}';
const legacyConfig = { index: 'logs-*', date_field: 'event.time' };

async function selectQueryType(label: string) {
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'elasticsearch:query.type' }));
  fireEvent.click(await screen.findByText(label, { selector: '.ant-select-item-option-content' }));
}

/** 用 setFieldsValue 而不是 Form.initialValues 填充表单（编辑器目录的表单初始化约定）。 */
function Harness({
  variables,
  queryType,
  config = legacyConfig,
  onSave,
}: {
  variables?: IVariable[];
  queryType?: string;
  config?: IVariable['config'];
  onSave?: (values: unknown) => void;
}) {
  const [form] = Form.useForm();

  React.useEffect(() => {
    form.setFieldsValue({
      datasource: { cate: 'elasticsearch', value: '${datasource}' },
      ...(queryType && { query: { query_type: queryType } }),
      definition: legacyDefinition,
      config,
    });
  }, [form, queryType, config]);

  return (
    <Form form={form} preserve={false} onFinish={onSave}>
      {/* 注册字段，贴近外层变量表单的真实结构；值仍由 setFieldsValue 在挂载后写入 */}
      <Form.Item name={['datasource', 'cate']} hidden>
        <div />
      </Form.Item>
      <Form.Item name={['datasource', 'value']} hidden>
        <div />
      </Form.Item>
      <VariableQuerybuilder variables={variables} />
      <button type='submit'>Save</button>
    </Form>
  );
}

describe('elasticsearch variable query builder', () => {
  beforeEach(() => {
    getFullFieldsMock.mockClear();
  });

  it('resolves a datasource variable before loading index fields', async () => {
    render(<Harness variables={variables} />);

    expect(screen.getByText('log_explorer:mode.raw_logs', { selector: '.ant-select-selection-item' })).toBeVisible();
    await waitFor(() => expect(getIndices).toHaveBeenCalledWith(3));
    await waitFor(() => expect(getFullFieldsMock).toHaveBeenCalledWith(3, 'logs-*', { type: 'date' }));
  });

  it('round-trips a legacy definition and its custom date field without changing the query', async () => {
    const onSave = jest.fn();
    render(<Harness onSave={onSave} />);
    expect(screen.getByLabelText('var.definition')).toHaveValue(legacyDefinition);
    expect(screen.getByLabelText('datasource:es.date_field')).toHaveValue(legacyConfig.date_field);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ definition: legacyDefinition, config: legacyConfig })));
  });

  it('fills in @timestamp when an older configuration only specifies the index', async () => {
    getFullFieldsMock.mockResolvedValueOnce({ fields: [{ name: 'event.time' }, { name: '@timestamp' }] });
    render(<Harness variables={variables} config={{ index: legacyConfig.index }} />);
    await waitFor(() => expect(screen.getByLabelText('datasource:es.date_field')).toHaveValue('@timestamp'));
    expect(screen.getByLabelText('var.definition')).toHaveValue(legacyDefinition);
  });

  it('cannot resolve a datasource variable when the runtime variables are not passed', async () => {
    render(<Harness />);

    // 未传 variables 时无法解析 `${datasource}`，不应发出字段请求（而非拿 undefined 去请求）
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 700));
    });
    expect(getFullFieldsMock).not.toHaveBeenCalled();
  });

  it('saves only the selected metadata query after switching from raw logs', async () => {
    const onSave = jest.fn();
    let finishLoading!: (result: { fields: { name: string }[] }) => void;
    getFullFieldsMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishLoading = resolve;
        }),
    );
    render(<Harness variables={variables} onSave={onSave} />);
    await waitFor(() => expect(getFullFieldsMock).toHaveBeenCalledWith(3, 'logs-*', { type: 'date' }));
    await selectQueryType('datasource:es.index');
    await act(async () => finishLoading({ fields: [{ name: '@timestamp' }] }));
    expect(screen.queryByLabelText('var.definition')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('datasource:es.date_field')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ datasource: { cate: 'elasticsearch', value: '${datasource}' }, query: { query_type: 'index' } }));
    await selectQueryType('datasource:es.indexPattern');
    await selectQueryType('log_explorer:mode.raw_logs');
    expect(screen.getByLabelText('var.definition')).toHaveValue(legacyDefinition);
    expect(screen.getByLabelText('datasource:es.date_field')).toHaveValue('event.time');
  });

  it('restores the saved index-pattern mode and reinstates validation when switching to raw logs', async () => {
    const onSave = jest.fn();
    render(<Harness queryType='index_pattern' onSave={onSave} />);
    expect(screen.getByText('datasource:es.indexPattern', { selector: '.ant-select-selection-item' })).toBeVisible();
    expect(screen.queryByLabelText('var.definition')).not.toBeInTheDocument();
    await selectQueryType('log_explorer:mode.raw_logs');
    fireEvent.change(screen.getByLabelText('var.definition'), { target: { value: '{' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('var.definition_msg2')).toBeVisible();
    expect(onSave).not.toHaveBeenCalled();
  });
});
