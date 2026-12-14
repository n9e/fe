/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import type { FormInstance } from 'antd/lib/form/Form';

import type PromGraph from '@/components/PromGraphCpt';
import { TooltipPinningContext } from '@/components/UPlotChart/TooltipPinningContext';
import type AiQueryDock from '@/components/AiQueryDock';
import type { useQueryDockActions } from '@/components/AiQueryDock/useQueryDockActions';
import Prometheus from './index';

type PromGraphProps = React.ComponentProps<typeof PromGraph>;
type AiQueryDockProps = React.ComponentProps<typeof AiQueryDock>;
type AiActionsOptions = Parameters<typeof useQueryDockActions>[0];

jest.mock('@/utils/constant', () => ({ SIZE: 8, IS_ENT: false }));
jest.mock('@/App', () => ({ basePrefix: '', CommonStateContext: React.createContext({}) }));

// The graph is the page's only child that matters here: it renders the three
// slots the AI entry points live in, and echoes the query it was handed.
jest.mock('@/components/PromGraphCpt', () => ({
  __esModule: true,
  default: (props: PromGraphProps) => (
    <div data-testid='graph' data-pinning-enabled={React.useContext(TooltipPinningContext)} data-time={JSON.stringify(props.defaultTime)}>
      <div data-testid='leading'>{props.queryExtra}</div>
      <div data-testid='notice'>{props.noticeBanner}</div>
      <div data-testid='extra'>{props.extra}</div>
      <div data-testid='promql'>{props.promQL}</div>
    </div>
  ),
}));
jest.mock('@/components/AiQueryDock', () => ({
  __esModule: true,
  default: (props: AiQueryDockProps) => <div data-testid='ai-dock' data-open={String(props.open)} />,
}));
const mockActions = { enabled: [] as boolean[] };
jest.mock('@/components/AiQueryDock/useQueryDockActions', () => ({
  useQueryDockActions: (options: AiActionsOptions) => {
    mockActions.enabled.push(options.enabled);
    return { progress: { phase: 'idle' }, canUndo: false, prepareTurn: jest.fn(), undo: jest.fn(), cancel: jest.fn(), invalidateUndo: jest.fn(), reset: jest.fn() };
  },
}));
jest.mock('@/services/warning', () => ({ getHistoryEventsById: jest.fn() }));
jest.mock('react-router-dom', () => ({ useLocation: () => ({ search: '' }), useHistory: () => ({ replace: jest.fn() }) }));
jest.mock('./HistoricalRecords', () => ({ __esModule: true, default: () => null, setLocalQueryHistory: jest.fn() }));
jest.mock('../components/ProbeBanner', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/TimeRangePicker', () => ({ timeRangeUnix: (range: unknown) => range, isMathString: () => false }));
jest.mock('@/components/AiChatNG/constants', () => ({ NAME_SPACE: 'ai' }));

const form = { validateFields: jest.fn(), setFieldsValue: jest.fn() } as unknown as FormInstance;

function renderPage() {
  return render(<Prometheus headerExtra={null} datasourceValue={1} form={form} />);
}

beforeEach(() => {
  mockActions.enabled = [];
});

it('disables click-to-pin for instant queries', () => {
  renderPage();
  expect(screen.getByTestId('graph')).toHaveAttribute('data-pinning-enabled', 'false');
});

it('forwards changed drilldown ranges and refresh flags without remounting', () => {
  const initial = { start: 'now-1h', end: 'now' };
  const page = render(<Prometheus headerExtra={null} datasourceValue={1} form={form} externalRange={initial} />);
  expect(screen.getByTestId('graph')).toHaveAttribute('data-time', JSON.stringify(initial));
  const changed = { start: 'now-6h', end: 'now', refreshFlag: 'refresh-1' };
  page.rerender(<Prometheus headerExtra={null} datasourceValue={1} form={form} externalRange={changed} />);
  expect(screen.getByTestId('graph')).toHaveAttribute('data-time', JSON.stringify(changed));
  const refreshed = { ...changed, refreshFlag: 'refresh-2' };
  page.rerender(<Prometheus headerExtra={null} datasourceValue={1} form={form} externalRange={refreshed} />);
  expect(screen.getByTestId('graph')).toHaveAttribute('data-time', JSON.stringify(refreshed));
});

describe('ai dock', () => {
  it('mounts the dock behind its trigger', () => {
    renderPage();
    expect(screen.getByTestId('ai-dock')).toHaveAttribute('data-open', 'false');
    expect(mockActions.enabled).not.toContain(true);

    fireEvent.click(screen.getByRole('button', { name: 'dock.open' }));

    expect(screen.getByTestId('ai-dock')).toHaveAttribute('data-open', 'true');
    expect(mockActions.enabled[mockActions.enabled.length - 1]).toBe(true);
  });
});
