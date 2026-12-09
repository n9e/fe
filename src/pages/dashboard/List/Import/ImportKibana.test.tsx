/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';

import { createDashboard, getDashboard, getDashboards } from '@/services/dashboardV2';
import { getFullFields, getIndices } from '@/pages/explorer/Elasticsearch/services';

import ImportKibana from './ImportKibana';

jest.mock('uuid', () => {
  let sequence = 0;
  return { v4: () => 'test-' + ++sequence };
});
jest.mock('@/utils/momentLocale', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/utils/constant', () => ({ IS_ENT: false }));
jest.mock('@/services/dashboardV2', () => ({ createDashboard: jest.fn(), getDashboards: jest.fn(), getDashboard: jest.fn() }));
jest.mock('@/pages/explorer/Elasticsearch/services', () => ({ getIndices: jest.fn(), getFullFields: jest.fn() }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, vars?: { count?: number; available?: number; total?: number; index?: string; name?: string; id?: string }) => {
      if (vars?.available !== undefined) return `${key}:${vars.available}/${vars.total}`;
      const value = vars?.count ?? vars?.index ?? vars?.name ?? vars?.id;
      return value === undefined ? key : key + ':' + value;
    },
  }),
}));

const saved = createDashboard as jest.Mock;
const list = getDashboards as jest.Mock;
const indices = getIndices as jest.Mock;
const dateFields = getFullFields as jest.Mock;
const datasource = { id: 8, name: '本地 ES' };

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false, addListener: jest.fn(), removeListener: jest.fn() }),
  });
});
beforeEach(() => {
  jest.resetAllMocks();
  list.mockResolvedValue([]);
  indices.mockResolvedValue(['demo-logs']);
  dateFields.mockResolvedValue({ fields: [{ name: '@timestamp', type: 'date' }] });
});

function board(id: string, title: string, panels: object[] = [{ type: 'markdown', panelIndex: 'text', embeddableConfig: { markdown: '**示例**' } }]) {
  return {
    id,
    type: 'dashboard',
    attributes: {
      title,
      panelsJSON: JSON.stringify(panels),
    },
  };
}

function upload(container: HTMLElement, rows: object[]) {
  const file = new File([rows.map((row) => JSON.stringify(row)).join('\n')], 'dashboards.ndjson', { type: 'application/x-ndjson' });
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
}

async function selectOption(combobox: HTMLElement, label: string) {
  fireEvent.mouseDown(combobox);
  const listbox = document.getElementById(combobox.getAttribute('aria-controls')!)!;
  const dropdown = listbox.closest<HTMLElement>('.ant-select-dropdown')!;
  const option = await within(dropdown).findByText(label, { selector: '.ant-select-item-option-content' });
  await act(async () => {
    fireEvent.click(option);
  });
}

it('requires a configured Elasticsearch data source before preview', async () => {
  const { container } = render(<ImportKibana busiId={9} datasources={[]} onOk={jest.fn()} />);
  upload(container, [board('one', '业务')]);

  expect(await screen.findByText('noDatasource')).toBeTruthy();
  expect(screen.getByRole('combobox', { name: 'datasource' }).getAttribute('aria-required')).toBe('true');
  expect((screen.getByRole('button', { name: 'preview' }) as HTMLButtonElement).disabled).toBe(true);
  expect(indices).not.toHaveBeenCalled();
});

it.each([
  { totalIndex: 'heartbeat-7.2', totalTimeField: '@timestamp', indexDefaults: ['heartbeat-7.2'], seriesVariable: 'kibana_index_2' },
  { totalIndex: 'heartbeat-7.1', totalTimeField: 'started_at', indexDefaults: ['heartbeat-7.1', 'heartbeat-7.2'], seriesVariable: 'kibana_index_3' },
])('shows the source of each mapping and saves index variables when the total uses $totalIndex', async ({ totalIndex, totalTimeField, indexDefaults, seriesVariable }) => {
  saved.mockResolvedValueOnce({ id: 1 });
  indices.mockResolvedValue(['demo-logs', 'heartbeat-7.1', 'heartbeat-7.2']);
  dateFields.mockImplementation(async (_id, index) => ({
    fields:
      index === 'demo-logs'
        ? [
            { name: 'event.time', type: 'date' },
            { name: '@timestamp', type: 'date' },
          ]
        : index === 'heartbeat-7.1'
        ? [{ name: 'started_at', type: 'date_nanos' }]
        : [
            { name: 'finished_at', type: 'date' },
            { name: '@timestamp', type: 'date' },
          ],
  }));
  const panel = {
    type: 'visualization',
    title: '端口走势',
    embeddableConfig: {
      attributes: {
        visState: JSON.stringify({
          type: 'metrics',
          params: { type: 'timeseries', index_pattern: 'heartbeat-7*', time_field: 'old_timestamp', series: [{ metrics: [{ type: 'count' }] }] },
        }),
      },
    },
  };
  const monitorTotal = {
    type: 'visualization',
    panelIndex: 'total',
    title: '监控总数',
    embeddableConfig: {
      attributes: { visState: JSON.stringify({ type: 'metric', aggs: [{ schema: 'metric', type: 'cardinality', params: { field: 'monitor.id' } }] }) },
    },
  };
  const dataView = { type: 'index-pattern', id: 'logs', attributes: { name: '业务日志', title: 'demo-logs', timeFieldName: 'event.time' } };
  const logsRef = { id: 'logs', type: 'index-pattern', name: 'logs' };
  const missingRef = { id: 'missing-view-id', type: 'index-pattern', name: 'total:kibanaSavedObjectMeta.searchSourceJSON.index' };
  const dashboard = { ...board('ports', '端口', [panel, monitorTotal]), references: [logsRef, missingRef] };
  const business = { ...board('business', '业务'), references: [logsRef] };
  const { container } = render(<ImportKibana busiId={9} datasources={[datasource, { id: 9, name: '其他 ES' }]} onOk={jest.fn()} />);
  upload(container, [dataView, dashboard, business]);

  const preview = (await screen.findByRole('button', { name: 'preview' })) as HTMLButtonElement;
  expect(preview.disabled).toBe(true);
  expect(indices).not.toHaveBeenCalled();
  await selectOption(screen.getByRole('combobox', { name: 'datasource' }), datasource.name);
  expect(indices).toHaveBeenCalledWith(datasource.id);

  const logs = within(screen.getByRole('region', { name: 'sourceDataView:业务日志' }));
  expect(logs.getByText('sourceIndex:demo-logs')).toBeTruthy();
  expect(await logs.findByText('demo-logs', { selector: '.ant-select-selection-item' })).toBeTruthy();
  expect(await logs.findByText('event.time', { selector: '.ant-select-selection-item' })).toBeTruthy();
  const missing = within(screen.getByRole('region', { name: 'sourceDataViewId:missing-view-id' }));
  expect(missing.getByText('missingView')).toBeTruthy();
  await selectOption(missing.getByRole('combobox', { name: 'index' }), totalIndex);

  const heartbeat = within(screen.getByRole('region', { name: 'sourceIndex:heartbeat-7*' }));
  const index = heartbeat.getByRole('combobox', { name: 'index' });
  const timeField = heartbeat.getByRole('combobox', { name: 'timeField' });
  expect(heartbeat.getByText('selectIndex')).toBeTruthy();
  expect((timeField as HTMLInputElement).disabled).toBe(true);
  await selectOption(index, 'heartbeat-7.1');
  expect(await heartbeat.findByText('started_at', { selector: '.ant-select-selection-item' })).toBeTruthy();
  await selectOption(index, 'heartbeat-7.2');
  expect(await heartbeat.findByText('@timestamp', { selector: '.ant-select-selection-item' })).toBeTruthy();
  await selectOption(timeField, 'finished_at');
  expect(dateFields).toHaveBeenCalledWith(datasource.id, 'heartbeat-7.2', { type: 'date' });

  fireEvent.click(preview);
  fireEvent.click(screen.getByRole('button', { name: 'back' }));
  expect(within(screen.getByRole('region', { name: 'sourceIndex:heartbeat-7*' })).getByText('finished_at', { selector: '.ant-select-selection-item' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'preview' }));
  fireEvent.click(screen.getByRole('checkbox', { name: '业务', exact: true }));
  fireEvent.click(screen.getByRole('button', { name: 'confirm:1' }));

  expect(await screen.findByText('saved:1')).toBeTruthy();
  const config = JSON.parse(saved.mock.calls[0][1].configs);
  expect(config.var.slice(1)).toMatchObject(
    indexDefaults.map((defaultValue, position) => ({ name: 'kibana_index_' + (position + 2), defaultValue, query: { query_type: 'index' } })),
  );
  expect(config.panels[0].targets[0].query).toMatchObject({ index: '$' + '{' + seriesVariable + '}', date_field: 'finished_at' });
  const totalSql = config.panels[1].targets[0].query.sql;
  expect(totalSql).toContain('FROM "${kibana_index_2}"');
  expect(totalSql).toContain(`WHERE "${totalTimeField}" >=`);
});

it('previews every dashboard and retries only the unsuccessful creation with its original identifier', async () => {
  const onOk = jest.fn();
  saved.mockResolvedValueOnce({ id: 1 }).mockRejectedValueOnce(new Error('temporary failure')).mockResolvedValueOnce({ id: 2 });
  const { container } = render(<ImportKibana busiId={9} datasources={[datasource]} onOk={onOk} />);
  upload(container, [board('first', '业务'), board('second', '端口')]);
  fireEvent.click(await screen.findByRole('button', { name: 'preview' }));
  expect(screen.getByText('previewSummary:2')).toBeTruthy();
  expect(saved).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'confirm:2' }));
  expect(await screen.findByText('temporary failure')).toBeTruthy();
  expect(screen.getByText('saved:1')).toBeTruthy();
  expect(screen.getByText('failed:1')).toBeTruthy();
  expect(onOk).not.toHaveBeenCalled();
  expect(saved).toHaveBeenCalledTimes(2);
  expect(saved.mock.calls[0][1].name).toBe('业务');
  expect(saved.mock.calls[1][1].name).toBe('端口');

  fireEvent.click(screen.getByRole('button', { name: 'retry:1' }));
  expect(await screen.findByText('saved:2')).toBeTruthy();
  expect(screen.queryByText('temporary failure')).toBeNull();
  expect(saved).toHaveBeenCalledTimes(3);
  expect(saved.mock.calls[2]).toEqual(saved.mock.calls[1]);
  expect(onOk).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'done' }));
  expect(onOk).toHaveBeenCalledTimes(1);
});

it('reads the full saved dashboard to recover a lost successful creation response', async () => {
  const onOk = jest.fn();
  saved.mockRejectedValueOnce(new Error('connection lost after save'));
  list.mockImplementationOnce(async () => [{ id: 17, ident: saved.mock.calls[0][1].ident }]);
  const getDetails = getDashboard as jest.Mock;
  getDetails.mockImplementationOnce(async () => ({ configs: saved.mock.calls[0][1].configs }));
  const { container } = render(<ImportKibana busiId={9} datasources={[datasource]} onOk={onOk} />);
  upload(container, [board('one', '业务')]);
  fireEvent.click(await screen.findByRole('button', { name: 'preview' }));
  fireEvent.click(screen.getByRole('button', { name: 'confirm:1' }));

  expect(await screen.findByText('saved:1')).toBeTruthy();
  expect(onOk).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'done' }));
  expect(onOk).toHaveBeenCalledTimes(1);
  expect(getDetails).toHaveBeenCalledWith(17);
  expect(saved).toHaveBeenCalledTimes(1);
});

it('shows the conversion report before saving and keeps the details in the import result', async () => {
  const onOk = jest.fn();
  saved.mockResolvedValueOnce({ id: 1 });
  const seriesPanel = {
    type: 'visualization',
    panelIndex: 'trend',
    title: '业务时序',
    embeddableConfig: {
      attributes: {
        visState: JSON.stringify({
          type: 'metrics',
          params: {
            type: 'timeseries',
            index_pattern: 'demo-logs',
            time_field: '@timestamp',
            series: [
              { label: '当日访问', metrics: [{ type: 'count' }] },
              { label: '告警阈值', offset_time: '1w', metrics: [{ type: 'count' }] },
            ],
          },
        }),
      },
    },
  };
  const unsupportedPanel = { type: 'map', panelIndex: 'map', title: '业务地图' };
  const rows = [
    board('anomaly', '异常业务分析', [seriesPanel, unsupportedPanel]),
    board('unavailable', '没有可用面板', [{ ...unsupportedPanel, title: '仅有地图' }]),
    board('unselected', '未选中的仪表盘'),
  ];
  const { container } = render(<ImportKibana busiId={9} datasources={[datasource]} onOk={onOk} />);
  upload(container, rows);
  const preview = (await screen.findByRole('button', { name: 'preview' })) as HTMLButtonElement;
  await waitFor(() => expect(preview.disabled).toBe(false));
  fireEvent.click(preview);
  expect(screen.getByText('reportTitle')).toBeTruthy();
  expect(screen.getByText('panels:1/2')).toBeTruthy();
  expect(screen.getByRole('button', { name: /issues:3/ }).getAttribute('aria-expanded')).toBe('true');
  expect(screen.getByRole('row', { name: /异常业务分析.*业务地图.*actions\.dropped.*reasons\.panelType/ })).toBeTruthy();
  expect(screen.getByRole('row', { name: /异常业务分析.*业务时序.*actions\.degraded.*告警阈值/ })).toBeTruthy();
  expect(saved).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox', { name: '未选中的仪表盘' }));
  fireEvent.click(screen.getByRole('button', { name: 'confirm:1' }));

  expect(await screen.findByText('resultTitle')).toBeTruthy();
  expect(screen.getByText('saved:1')).toBeTruthy();
  expect(screen.getByText('unavailable:1')).toBeTruthy();
  expect(screen.getByText('warnings:3')).toBeTruthy();
  const unavailableBoard = within(screen.getByText('unavailableLabel').closest('section')!);
  expect(unavailableBoard.getByText('没有可用面板')).toBeTruthy();
  expect(screen.queryByText('未选中的仪表盘')).toBeNull();
  expect(screen.getByRole('row', { name: /异常业务分析.*业务时序.*告警阈值/ })).toBeTruthy();
  expect(screen.getByRole('row', { name: /没有可用面板.*仅有地图.*actions\.dropped/ })).toBeTruthy();
  expect(saved).toHaveBeenCalledTimes(1);
  expect(JSON.parse(saved.mock.calls[0][1].configs).panels).toEqual([expect.objectContaining({ name: '业务时序', targets: [expect.objectContaining({ legend: '当日访问' })] })]);
  expect(onOk).not.toHaveBeenCalled();
});
