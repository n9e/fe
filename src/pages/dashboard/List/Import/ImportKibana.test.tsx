/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';

import { createDashboard, getDashboard, getDashboards } from '@/services/dashboardV2';

import ImportKibana from './ImportKibana';

jest.mock('uuid', () => {
  let sequence = 0;
  return { v4: () => 'test-' + ++sequence };
});
jest.mock('@/utils/momentLocale', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/utils/constant', () => ({ IS_ENT: false }));
jest.mock('@/services/dashboardV2', () => ({ createDashboard: jest.fn(), getDashboards: jest.fn(), getDashboard: jest.fn() }));
jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, vars?: { count?: number }) => (typeof vars?.count === 'number' ? key + ':' + vars.count : key) }),
}));

const saved = createDashboard as jest.Mock;
const list = getDashboards as jest.Mock;

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: () => ({ matches: false, addListener: jest.fn(), removeListener: jest.fn() }),
  });
});
beforeEach(() => {
  jest.clearAllMocks();
  list.mockResolvedValue([]);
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

it('previews every dashboard and retries only the unsuccessful creation with its original identifier', async () => {
  const onOk = jest.fn();
  saved.mockResolvedValueOnce({ id: 1 }).mockRejectedValueOnce(new Error('temporary failure')).mockResolvedValueOnce({ id: 2 });
  const { container } = render(<ImportKibana busiId={9} datasources={[]} onOk={onOk} />);
  const file = new File([[board('first', '业务'), board('second', '端口')].map((object) => JSON.stringify(object)).join('\n')], 'dashboards.ndjson', {
    type: 'application/x-ndjson',
  });
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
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
  const { container } = render(<ImportKibana busiId={9} datasources={[]} onOk={onOk} />);
  const file = new File([JSON.stringify(board('one', '业务'))], 'dashboards.ndjson', { type: 'application/x-ndjson' });
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
  fireEvent.click(await screen.findByRole('button', { name: 'preview' }));
  fireEvent.click(screen.getByRole('button', { name: 'confirm:1' }));

  expect(await screen.findByText('saved:1')).toBeTruthy();
  expect(onOk).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'done' }));
  expect(onOk).toHaveBeenCalledTimes(1);
  expect(getDetails).toHaveBeenCalledWith(17);
  expect(saved).toHaveBeenCalledTimes(1);
});

it('reports partial and omitted panels after saving, and lists dashboards with nothing importable', async () => {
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
  const { container } = render(<ImportKibana busiId={9} datasources={[{ id: 8, name: '本地 ES' }]} onOk={onOk} />);
  const file = new File([rows.map((row) => JSON.stringify(row)).join('\n')], 'dashboards.ndjson', { type: 'application/x-ndjson' });
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
  fireEvent.click(await screen.findByRole('button', { name: 'preview' }));
  expect(screen.queryByText(/告警阈值|业务地图/)).toBeNull();
  fireEvent.click(screen.getByRole('checkbox', { name: '未选中的仪表盘' }));
  fireEvent.click(screen.getByRole('button', { name: 'confirm:1' }));

  expect(await screen.findByText('resultTitle')).toBeTruthy();
  expect(screen.getByText('saved:1')).toBeTruthy();
  expect(screen.getByText('unavailable:1')).toBeTruthy();
  expect(screen.getByText('warnings:3')).toBeTruthy();
  expect(screen.getByText('没有可用面板')).toBeTruthy();
  expect(screen.queryByText('未选中的仪表盘')).toBeNull();
  const result = within(screen.getByText('异常业务分析').closest('section')!);
  const notes = result.getByText('issues:2');
  expect(notes.closest('details')?.open).toBe(false);
  fireEvent.click(notes);
  expect(result.getByText('actions.degraded').closest('details')?.open).toBe(true);
  expect(result.getByText(/告警阈值/)).toBeTruthy();
  expect(result.getByText('actions.dropped')).toBeTruthy();
  expect(result.getByText(/业务地图/)).toBeTruthy();
  expect(saved).toHaveBeenCalledTimes(1);
  expect(JSON.parse(saved.mock.calls[0][1].configs).panels).toEqual([expect.objectContaining({ name: '业务时序', targets: [expect.objectContaining({ legend: '当日访问' })] })]);
  expect(onOk).not.toHaveBeenCalled();
});
