/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

import type { IRawTimeRange } from '@/components/TimeRangePicker';
import type AiQueryDock from './index';
import type { QueryDockControl, QueryDockSnapshot, useQueryDockActions } from './useQueryDockActions';
import { useAiQueryDock } from './useAiQueryDock';
import type { AiQueryDockAdapter, AiQueryDockOptions } from './useAiQueryDock';

type AiQueryDockProps = React.ComponentProps<typeof AiQueryDock>;
type AiActionsOptions = Parameters<typeof useQueryDockActions>[0];
type Snapshot = QueryDockSnapshot & { range?: IRawTimeRange };

jest.mock('@/components/AiChatNG/constants', () => ({ NAME_SPACE: 'ai' }));
jest.mock('@/components/TimeRangePicker', () => ({ timeRangeUnix: () => ({ start: 100, end: 200 }) }));
jest.mock('@/components/AiChatNG/recommend', () => ({
  getCurrentPageUrl: () => '/page?data_source_id=12&prom_ql=old&start=1&end=2&mode=graph',
  buildPageFrom: (options: { url: string; param?: Record<string, unknown> }) => ({ url: options.url, param: options.param }),
}));
let dockProps: AiQueryDockProps | undefined;
jest.mock('./index', () => ({
  __esModule: true,
  default: (props: AiQueryDockProps) => {
    dockProps = props;
    return (
      <div data-testid='ai-dock' data-open={String(props.open)} data-ai-surface='query-dock'>
        <input aria-label='ask' />
      </div>
    );
  },
}));
let mockCanAccess = true;
jest.mock('@/components/AiChat/hooks/useFlashAiAccess', () => ({ useCanAccessFlashAiChat: () => mockCanAccess }));
const mockActions = { options: [] as AiActionsOptions[], cancel: jest.fn() };
jest.mock('./useQueryDockActions', () => ({
  useQueryDockActions: (options: AiActionsOptions) => {
    mockActions.options.push(options);
    return { progress: { phase: 'idle' }, canUndo: false, prepareTurn: jest.fn(), undo: jest.fn(), cancel: mockActions.cancel, invalidateUndo: jest.fn(), reset: jest.fn() };
  },
}));

const adapter: AiQueryDockAdapter = {
  datasourceType: 'prometheus',
  statementParam: 'promql',
  action: { name: 'set_metric_query', argument: 'promql', language: 'PromQL expression', followUpExample: 'by env', page: { title: 'Metric explorer', summary: 'PromQL' } },
  prompts: ['dock.prompt_cpu'],
};
const control: QueryDockControl<Snapshot> = {
  snapshot: () => ({ query: ' up ', range: { start: 'now-1h', end: 'now' } }),
  revision: () => 0,
  fill: jest.fn(),
  run: jest.fn(),
  restore: jest.fn(),
  queryInput: () => null,
  queryButton: () => null,
};

function Host(props: Pick<AiQueryDockOptions<Snapshot>, 'pageParams' | 'onToggle'>) {
  const ai = useAiQueryDock(adapter, { datasourceValue: 7, getControl: () => control, ...props });
  return (
    <div>
      {ai.trigger}
      {ai.dock}
    </div>
  );
}

beforeEach(() => {
  mockCanAccess = true;
  mockActions.options = [];
  mockActions.cancel.mockClear();
  dockProps = undefined;
});

describe('useAiQueryDock', () => {
  it('opens behind its trigger, and only then lets the assistant write', () => {
    const onToggle = jest.fn();
    render(<Host onToggle={onToggle} />);
    expect(screen.getByTestId('ai-dock')).toHaveAttribute('data-open', 'false');
    expect(mockActions.options.map((options) => options.enabled)).not.toContain(true);

    fireEvent.click(screen.getByRole('button', { name: 'dock.open' }));

    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('ai-dock')).toHaveAttribute('data-open', 'true');
    expect(mockActions.options[mockActions.options.length - 1]).toMatchObject({ enabled: true, datasourceValue: 7, action: adapter.action });
  });

  it('describes the page when a message is sent, under the adapter statement key and with the page params', () => {
    render(<Host pageParams={() => ({ query_parameters: { table: 'access_log' } })} />);
    const pageFrom = dockProps!.pageFrom as () => unknown;
    expect(pageFrom()).toEqual({
      url: '/page?mode=graph',
      param: { datasource_type: 'prometheus', datasource_id: 7, promql: 'up', start: '100', end: '200', query_parameters: { table: 'access_log' } },
    });
  });

  it('turns the prompt keys into label and question', () => {
    render(<Host />);
    expect(dockProps!.promptList).toEqual([{ label: 'dock.prompt_cpu', value: 'dock.prompt_cpu_query' }]);
  });

  it('stops the running turn when closed', () => {
    render(<Host />);
    fireEvent.click(screen.getByRole('button', { name: 'dock.open' }));
    act(() => dockProps!.onClose());
    expect(mockActions.cancel).toHaveBeenCalled();
    expect(screen.getByTestId('ai-dock')).toHaveAttribute('data-open', 'false');
  });
});

it('hides both the trigger and chat and disables page actions without access', () => {
  mockCanAccess = false;
  render(<Host />);
  expect(screen.queryByRole('button', { name: 'dock.open' })).toBeNull();
  expect(screen.queryByTestId('ai-dock')).toBeNull();
  expect(mockActions.options.every((option) => !option.enabled)).toBe(true);
});

it('unmounts an open dock, cancels work and does not reopen after access returns', () => {
  const { rerender } = render(<Host />);
  fireEvent.click(screen.getByRole('button', { name: 'dock.open' }));
  mockCanAccess = false;
  rerender(<Host />);
  expect(screen.queryByTestId('ai-dock')).toBeNull();
  expect(mockActions.cancel).toHaveBeenCalled();
  expect(mockActions.options[mockActions.options.length - 1].enabled).toBe(false);
  mockCanAccess = true;
  rerender(<Host />);
  expect(screen.getByTestId('ai-dock')).toHaveAttribute('data-open', 'false');
});

it('hands the keyboard back to its trigger when closed from inside, not when another dock takes over', () => {
  render(<Host />);
  const trigger = screen.getByRole('button', { name: 'dock.open' });
  fireEvent.click(trigger);
  screen.getByLabelText('ask').focus();
  act(() => dockProps!.onClose());
  expect(document.activeElement).toBe(trigger);

  fireEvent.click(trigger);
  trigger.blur();
  act(() => dockProps!.onClose());
  expect(document.activeElement).toBe(document.body);
});
