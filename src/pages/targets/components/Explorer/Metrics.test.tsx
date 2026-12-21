/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { buildLabelFilterAndExpression } from '@/pages/metricsBuiltin/services';
import Metrics from './Metrics';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
jest.mock('@/components/Markdown', () => () => null);
jest.mock('@/components/usePagination', () => () => ({ pageSize: 20 }));
jest.mock('@/pages/dashboard/VariableConfig/utils', () => ({ escapePromQLString: (value: string) => value }));
jest.mock('@/pages/metricsBuiltin/services', () => ({
  buildLabelFilterAndExpression: jest.fn(),
  getTypes: () => Promise.resolve([]),
  getCollectors: () => Promise.resolve([]),
}));
jest.mock('@/pages/builtInComponents/services', () => ({ getComponents: () => Promise.resolve([]) }));
jest.mock('ahooks', () => ({
  ...jest.requireActual('ahooks'),
  useAntdTable: () => ({
    tableProps: {
      dataSource: [
        { id: 1, name: 'Metric A', expression: 'a', typ: 'Linux' },
        { id: 2, name: 'Metric B', expression: 'b', typ: 'Linux' },
      ],
      pagination: {},
    },
  }),
}));

let pending: Map<string, (value: string) => void>;
beforeEach(() => {
  pending = new Map();
  jest.mocked(buildLabelFilterAndExpression).mockImplementation(({ promql }) => new Promise((resolve) => pending.set(promql, resolve)));
});

test('a late automatic selection cannot replace the latest inline choice', async () => {
  const onSelect = jest.fn();
  render(<Metrics inline selectedIdents={['host']} setExplorerDrawerData={onSelect} />);
  fireEvent.click(screen.getByText('Metric B'));
  await act(async () => pending.get('b')!('b{ident="host"}'));
  await act(async () => pending.get('a')!('a{ident="host"}'));
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenLastCalledWith(expect.objectContaining({ id: 2, expression: 'b{ident="host"}' }));
  expect(screen.getByText('Metric B').closest('tr')).toHaveClass('n9e-hosts-explorer-metrics-row-selected');
});

test('normal multi-panel exploration retains every selected metric', async () => {
  const onSelect = jest.fn();
  render(<Metrics selectedIdents={['host']} setExplorerDrawerData={onSelect} />);
  fireEvent.click(screen.getByText('Metric A'));
  fireEvent.click(screen.getByText('Metric B'));
  await act(async () => pending.get('b')!('b{ident="host"}'));
  await act(async () => pending.get('a')!('a{ident="host"}'));
  expect(onSelect.mock.calls.map(([metric]) => metric.id)).toEqual([2, 1]);
});
