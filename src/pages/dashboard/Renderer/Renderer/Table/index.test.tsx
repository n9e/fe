/** @jest-environment jsdom */
import React from 'react';
import { render } from '@testing-library/react';
import { Table } from 'antd';
import TablePanel from './index';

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
