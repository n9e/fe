/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { getMetric, getQueryResult } from '@/services/dashboardV2';
import NextStepModal from './NextStepModal';

jest.mock('@/App', () => ({ basePrefix: '/flashcat', CommonStateContext: require('react').createContext({ isPlus: true }) }));
jest.mock('@/components/AdvancedWrap/utils', () => ({ allCates: [{ value: 'prometheus', type: ['metric'] }], getCateDisplayLabel: () => 'Prometheus' }));
jest.mock('@/components/TemplateMatch', () => () => null);
jest.mock('@/components/UsageDocs', () => () => null);
jest.mock('@/services/dashboardV2', () => ({ getMetric: jest.fn(), getQueryResult: jest.fn() }));
jest.mock('../config', () => ({ helpLinkMap: {} }));
jest.mock('../locale', () => ({}));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'zh_CN' } }) }));

const props = { datasourceId: 2, pluginType: 'prometheus', name: 'prom', onClose: jest.fn(), onEdit: jest.fn() };

beforeEach(() => {
  jest.clearAllMocks();
  (getMetric as jest.Mock).mockResolvedValue({ data: ['up'] });
  (getQueryResult as jest.Mock).mockResolvedValue({ data: { result: [{ value: [0, '1700000000'] }] } });
});

it.each(['saved', 'updated'] as const)('waits for a manual check after an Edge datasource is %s', async (mode) => {
  render(<NextStepModal {...props} mode={mode} queryViaEdge verification={{ state: 'saved_unverified' }} />);
  expect(screen.getByText('result.edge_probe_hint')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /result.explore_btn/ })).toHaveAttribute('href', '/flashcat/metric/explorer?data_source_name=prometheus&data_source_id=2');
  expect(getMetric).not.toHaveBeenCalled();
  expect(getQueryResult).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'result.probe_btn' }));
  expect(await screen.findByText('result.has_data')).toBeInTheDocument();
  expect(getMetric).toHaveBeenCalledTimes(1);
  expect(getQueryResult).toHaveBeenCalledTimes(1);
});

it.each(['saved', 'updated', 'inspect'] as const)('keeps automatic checks for direct saves and list inspection (%s)', async (mode) => {
  render(<NextStepModal {...props} mode={mode} queryViaEdge={mode === 'inspect'} verification={mode === 'inspect' ? undefined : { state: 'saved_unverified' }} />);
  expect(await screen.findByText('result.has_data')).toBeInTheDocument();
  expect(getMetric).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('result.edge_probe_hint')).not.toBeInTheDocument();
});
