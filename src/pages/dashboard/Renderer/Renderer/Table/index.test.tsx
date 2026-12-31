/** @jest-environment jsdom */
import React from 'react';
import { render } from '@testing-library/react';
import { Table } from 'antd';
import TablePanel from './index';
import { downloadCsv } from './utils';

jest.mock('./utils', () => ({ ...jest.requireActual('./utils'), downloadCsv: jest.fn() }));

jest.mock('antd', () => ({ Table: jest.fn(() => null) }));
jest.mock('ahooks', () => ({ useSize: () => ({ width: 800, height: 400 }) }));
jest.mock('@fc-components/use-antd-resizable-header', () => ({ useAntdResizableHeader: ({ columns }) => ({ resizableColumns: columns }) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key) => key }) }));
jest.mock('../../../globalState', () => ({ useGlobalState: () => [] }));
jest.mock('@/pages/dashboard/Variables/utils/replaceTemplateVariables', () => ({ useReplaceTemplateVariables: () => jest.fn() }));

it('filters the current value by mapped text in labelsOfSeriesToRows', () => {
  const values: React.ComponentProps<typeof TablePanel>['values'] = {
    id: 'cpu',
    name: 'CPU 明细',
    type: 'table',
    description: '',
    layout: { x: 0, y: 0, w: 24, h: 8, i: 'cpu' },
    targets: [],
    custom: { displayMode: 'labelsOfSeriesToRows', calc: 'lastNotNull', columns: ['cm_name', 'value'] },
    options: { valueMappings: [{ type: 'special', match: { special: 1 }, result: { text: '正常', color: 'green' } }] },
    overrides: [],
  };
  const series = [
    { id: 'cpu1', refId: 'A', metric: { cm_name: 'host1' }, data: [[1700000000, 1]] },
    { id: 'cpu2', refId: 'A', metric: { cm_name: 'host2' }, data: [[1700000000, 2]] },
  ];
  render(<TablePanel values={values} series={series} />);
  if (!jest.isMockFunction(Table)) throw new Error('Expected a mocked Table');
  const { columns, dataSource } = Table.mock.calls.at(-1)![0];
  const value = columns.find((column) => column.dataIndex === 'value');
  expect(dataSource.map((row) => value.onFilter('111', row))).toEqual([false, false]);
  expect(dataSource.map((row) => value.onFilter('正常', row))).toEqual([true, false]);
});

it.each(['seriesToRows', 'labelsOfSeriesToRows', 'labelValuesToRows'])('keeps %s origin timestamps and CSV in the dashboard timezone', (displayMode) => {
  const values: React.ComponentProps<typeof TablePanel>['values'] = {
    id: 'origin',
    name: 'Origin',
    type: 'table',
    description: '',
    layout: { i: 'origin', x: 0, y: 0, w: 12, h: 4 },
    targets: [],
    custom: { displayMode, calc: 'origin', columns: ['__time__', 'value', 'load'], aggrDimension: ['__time__'] },
    options: {},
    overrides: [{ matcher: { id: 'byName', value: 'load' }, properties: { standardOptions: { unit: 'percent' } } }],
  };
  const series = [{ id: 'cpu', refId: 'A', metric: { load: '50' }, data: [[1798684240, 1]] }];
  const ref = React.createRef<{ exportCsv: () => void }>();
  const panel = (timezone: string) => <TablePanel ref={ref} values={values} series={series} timezone={timezone} />;
  const { rerender } = render(panel('utc'));
  const timestamp = () => {
    if (!jest.isMockFunction(Table)) throw new Error('Expected mocked Table');
    const { columns, dataSource } = Table.mock.calls.at(-1)![0];
    return columns.find((column) => column.dataIndex === '__time__').render(dataSource[0].__time__, dataSource[0]).props.text;
  };
  const checkTime = (expected: string) => {
    expect(timestamp()).toBe(expected);
    ref.current!.exportCsv();
    const row = jest.mocked(downloadCsv).mock.calls.at(-1)?.[0][1];
    expect(row[0]).toBe(expected);
    if (displayMode === 'labelsOfSeriesToRows') expect(row[2]).toBe('50 %');
  };
  checkTime('2026-12-31 02:30:40');
  rerender(panel('Asia/Shanghai'));
  checkTime('2026-12-31 10:30:40');
});
