/** @jest-environment jsdom */

import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfigProvider } from 'antd';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: Record<string, unknown>) => (options ? `${key} ${Object.values(options).join(' ')}` : key),
    i18n: { language: 'en_US' },
  }),
}));
jest.mock('array-move', () => ({ arrayMoveImmutable: (items: unknown[]) => items }));
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: jest.fn() }));
jest.mock('@/utils/constant', () => ({ DatasourceCateEnum: { prometheus: 'prometheus', elasticsearch: 'elasticsearch' } }));
jest.mock('../EditModal/Variable', () => {
  const React = jest.requireActual('react');
  return {
    __esModule: true,
    default: ({ data, onOk, onCancel }: { data: { name: string }; onOk: (value: { name: string }) => void; onCancel: () => void }) =>
      React.createElement(
        'div',
        null,
        React.createElement('button', { type: 'button', onClick: () => onOk({ ...data, name: 'renamed' }) }, 'mock-save-rename'),
        React.createElement('button', { type: 'button', onClick: onCancel }, 'mock-cancel-edit'),
      ),
  };
});

import EditModal from '../EditModal';
import { createDashboardRuntimeStore, DashboardRuntimeProvider } from '../../globalState';
import { prepareVariableRename } from '../../Detail/utils/variableRename';
import { createDashboardConfig } from '../../test/fixtures/dashboardConfig';
import { buildDependencyGraph } from '../VariableManagerContext';
import replaceTemplateVariables from '../utils/replaceTemplateVariables';
import { countVariableReferences } from '../utils/variableReferences';
import type { IDashboardConfig, IPanel } from '../../types';
import type { IVariable, VariableRenameHandler } from '../types';

const createVariable = (): IVariable => ({
  name: 'original',
  type: 'textbox',
  definition: '',
  defaultValue: 'default',
  value: 'selected',
  datasource: { cate: 'prometheus' },
});

function renderEditModal({
  getReferenceCount = () => 0,
  search = '?keep=1&original=selected',
  variables = [createVariable()],
  onRenameImplementation,
}: {
  getReferenceCount?: (name: string) => number;
  search?: string;
  variables?: IVariable[];
  onRenameImplementation?: VariableRenameHandler;
} = {}) {
  const store = createDashboardRuntimeStore();
  store.setGlobalState('variablesWithOptions', variables);
  store.setGlobalState('dashboardMeta', {
    id: 42,
    group_id: 1,
    dashboardId: '42',
    variableConfigWithOptions: variables,
    graphTooltip: 'default',
    graphZoom: 'default',
    public: 0,
    public_cate: 0,
  });

  const history = createMemoryHistory({ initialEntries: [`/dashboard${search}`] });
  const onChange = jest.fn();
  const onRename = jest.fn(onRenameImplementation);
  const setVisible = jest.fn();
  const view = render(
    <ConfigProvider virtual={false}>
      <DashboardRuntimeProvider store={store}>
        <Router history={history}>
          <EditModal visible setVisible={setVisible} onChange={onChange} onRename={onRename} getReferenceCount={getReferenceCount} />
        </Router>
      </DashboardRuntimeProvider>
    </ConfigProvider>,
  );

  return { ...view, history, onChange, onRename, setVisible, store };
}

async function openVariableEditor(name = 'original') {
  fireEvent.click(await screen.findByText(name));
  fireEvent.click(await screen.findByRole('button', { name: 'mock-save-rename' }));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
});

test('有引用时改名会先让用户选择是否更新引用', async () => {
  const { onChange, onRename, store } = renderEditModal({ getReferenceCount: () => 2 });

  await openVariableEditor();

  expect(await screen.findByText('var.rename_reference_content original renamed 2')).toBeInTheDocument();
  expect(store.getGlobalState('variablesWithOptions').map((item) => item.name)).toEqual(['original']);
  expect(onChange).not.toHaveBeenCalled();
  expect(onRename).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'var.rename_reference_update 2' }));

  await waitFor(() => expect(store.getGlobalState('variablesWithOptions').map((item) => item.name)).toEqual(['renamed']));
  expect(onRename).toHaveBeenCalledWith('original', 'renamed', [expect.objectContaining({ name: 'renamed' })]);
  expect(onChange).not.toHaveBeenCalled();
});

test('选择更新引用后，改写后的面板配置可直接用于渲染', async () => {
  const config = createDashboardConfig([{ targets: [{ refId: 'A', expr: 'metric{host="$original"}' }] }], [{ name: 'original', definition: '' }]);
  let renderedPanels: IPanel[] | undefined;
  const { onRename } = renderEditModal({
    getReferenceCount: () => 1,
    onRenameImplementation: (oldName, newName, variables) => {
      renderedPanels = prepareVariableRename(config, oldName, newName, variables).panels;
    },
  });

  await openVariableEditor();
  fireEvent.click(await screen.findByRole('button', { name: 'var.rename_reference_update 1' }));

  await waitFor(() => expect(renderedPanels?.[0].targets?.[0].expr).toBe('metric{host="$renamed"}'));
  expect(onRename).toHaveBeenCalledWith('original', 'renamed', [expect.objectContaining({ name: 'renamed' })]);
});

test('同步改名后，保存配置和运行时依赖都使用新的格式化引用', async () => {
  const project: IVariable = {
    name: 'project',
    type: 'custom',
    datasource: { cate: 'prometheus' },
    definition: 'east,west',
    multi: true,
    value: ['east', 'west'],
    options: [
      { label: 'East', value: 'east' },
      { label: 'West', value: 'west' },
    ],
  };
  const definition = (ref: string) => JSON.stringify({ find: 'terms', field: 'service.keyword', query: `project:${ref}` });
  const services = {
    name: 'services',
    type: 'query',
    datasource: { cate: 'elasticsearch', value: 7 },
    config: { index: 'logs-*', date_field: '@timestamp' },
    definition: definition('${project:csv}'),
  } satisfies IVariable;
  const { value, options, ...savedProject } = project;
  const config = createDashboardConfig([], [savedProject, services]);
  // A returned option may contain the same text as a reference in the query definition.
  const selection = { value: '${project:csv}', options: [{ label: 'literal', value: '${project:csv}' }] };
  let saved: IDashboardConfig = config;
  const { store } = renderEditModal({
    variables: [project, { ...services, ...selection }],
    getReferenceCount: (name) => countVariableReferences(config, name),
    onRenameImplementation: (oldName, newName, variables) => {
      const result = prepareVariableRename(config, oldName, newName, variables);
      saved = result.configs;
      return result.variablesWithOptions;
    },
  });

  await openVariableEditor('project');
  fireEvent.click(await screen.findByRole('button', { name: 'var.rename_reference_update 1' }));

  const expectedDefinition = definition('${renamed:csv}');
  expect(saved.var).toEqual([
    { ...savedProject, name: 'renamed' },
    { ...services, definition: expectedDefinition },
  ]);
  const runtime = store.getGlobalState('variablesWithOptions');
  expect(runtime).toEqual([
    { ...project, name: 'renamed' },
    { ...services, ...selection, definition: expectedDefinition },
  ]);
  expect(buildDependencyGraph(runtime).dependenciesByName.services).toEqual(['renamed']);
  expect(replaceTemplateVariables(runtime[1].definition, { variables: runtime })).toBe(definition('east,west'));
  expect(countVariableReferences(saved, 'project')).toBe(0);
});

test('选择仅改名时保留引用配置，并通过普通变量变更回调保存', async () => {
  const original = createVariable();
  const dependent: IVariable = { name: 'service', type: 'query', datasource: { cate: 'prometheus' }, definition: 'label_values(up{project="${original:csv}"}, service)' };
  const { onChange, onRename, store } = renderEditModal({ variables: [original, dependent], getReferenceCount: () => 1 });

  await openVariableEditor();
  fireEvent.click(await screen.findByRole('button', { name: 'var.rename_reference_only' }));

  const expected = [{ ...original, name: 'renamed' }, dependent];
  await waitFor(() => expect(store.getGlobalState('variablesWithOptions')).toEqual(expected));
  expect(onChange).toHaveBeenCalledWith(expected);
  expect(onRename).not.toHaveBeenCalled();
});

test('返回编辑会关闭选择框且不提交改名', async () => {
  const { onChange, onRename, store } = renderEditModal({ getReferenceCount: () => 1 });

  await openVariableEditor();
  fireEvent.click(await screen.findByRole('button', { name: 'var.rename_reference_back' }));

  await waitFor(() => expect(screen.queryByText(/^var\.rename_reference_content/)).not.toBeInTheDocument());
  expect(screen.getByRole('button', { name: 'mock-save-rename' })).toBeInTheDocument();
  expect(store.getGlobalState('variablesWithOptions').map((item) => item.name)).toEqual(['original']);
  expect(onChange).not.toHaveBeenCalled();
  expect(onRename).not.toHaveBeenCalled();
});

test('没有引用时直接改名，不显示选择框', async () => {
  const { onChange, onRename, store } = renderEditModal();

  await openVariableEditor();

  await waitFor(() => expect(store.getGlobalState('variablesWithOptions').map((item) => item.name)).toEqual(['renamed']));
  expect(screen.queryByText(/^var\.rename_reference_content/)).not.toBeInTheDocument();
  expect(onRename).toHaveBeenCalledWith('original', 'renamed', [expect.objectContaining({ name: 'renamed' })]);
  expect(onChange).not.toHaveBeenCalled();
});

test('删除有引用的变量时取消会保留变量、URL 和本地值', async () => {
  const { history, store } = renderEditModal({ getReferenceCount: () => 1 });
  localStorage.setItem('dashboard_v6_42_original', 'selected');
  const deleteIcon = document.querySelector('.anticon-delete');

  expect(deleteIcon).not.toBeNull();
  fireEvent.click(deleteIcon!.closest('button')!);
  expect(await screen.findByText('var.reference_delete_title original')).toBeInTheDocument();
  expect(screen.getByText('var.reference_delete_content 1')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.cancel' }));

  await waitFor(() => expect(screen.queryByText(/^var\.reference_delete_title/)).not.toBeInTheDocument());
  expect(store.getGlobalState('variablesWithOptions').map((item) => item.name)).toEqual(['original']);
  expect(history.location.search).toBe('?keep=1&original=selected');
  expect(localStorage.getItem('dashboard_v6_42_original')).toBe('selected');
});

test('确认删除被引用的变量会删除定义并清理 URL 和本地值', async () => {
  const { history, onChange, store } = renderEditModal({ getReferenceCount: () => 1 });
  localStorage.setItem('dashboard_v6_42_original', 'selected');
  const deleteIcon = document.querySelector('.anticon-delete');

  fireEvent.click(deleteIcon!.closest('button')!);
  fireEvent.click(await screen.findByRole('button', { name: 'var.reference_delete_confirm' }));

  await waitFor(() => expect(store.getGlobalState('variablesWithOptions')).toEqual([]));
  expect(onChange).toHaveBeenCalledWith([]);
  expect(history.location.search).toBe('?keep=1');
  expect(localStorage.getItem('dashboard_v6_42_original')).toBeNull();
});

test('没有引用时直接删除变量', async () => {
  const { onChange, store } = renderEditModal();
  const deleteIcon = document.querySelector('.anticon-delete');

  fireEvent.click(deleteIcon!.closest('button')!);

  await waitFor(() => expect(store.getGlobalState('variablesWithOptions')).toEqual([]));
  expect(screen.queryByText(/^var\.reference_delete_title/)).not.toBeInTheDocument();
  expect(onChange).toHaveBeenCalledWith([]);
});
