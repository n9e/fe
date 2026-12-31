/** @jest-environment jsdom */
import React from 'react';
import { render, screen } from '@testing-library/react';

import PageActionBlock from './PageActionBlock';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string, options?: { message?: string }) => (options?.message ? `${key}|${options.message}` : key) }),
}));

describe('PageActionBlock', () => {
  it('does not repeat the runtime English failure prefix after the localized status', () => {
    render(
      <PageActionBlock
        request={{ call_id: 'call-1', name: 'fill_log_template_pattern', args: { pattern: '(?P<message>.*)' } }}
        state={{
          ok: false,
          status: 'failed',
          action: 'fill_log_template_pattern',
          message: 'The action failed: AI 生成的 Pattern 未通过预览：候选 Pattern 无法匹配完整日志样例',
        }}
      />,
    );

    expect(screen.getByText('page_action.failed_reason|AI 生成的 Pattern 未通过预览：候选 Pattern 无法匹配完整日志样例')).toBeTruthy();
    expect(screen.queryByText(/The action failed/)).toBeNull();
  });

  const request = { call_id: 'call-1', name: 'set_metric_query', args: { promql: 'up', time_range: { start: 'now-6h', end: 'now' }, follow_up: 'group by env' } };
  const ok = (result: unknown) => ({ ok: true, status: 'ok' as const, action: 'set_metric_query', result });

  it('says the action is under way while the page runs it', () => {
    render(<PageActionBlock request={request} state='running' />);
    expect(screen.getByText('page_action.running')).toBeTruthy();
    expect(screen.queryByText('page_action.not_run')).toBeNull();
  });

  it('tells a query that found nothing from one that delivered', () => {
    const { rerender } = render(<PageActionBlock request={request} state={ok({ empty: true, count: 0 })} />);
    expect(screen.getByText('page_action.done_empty')).toBeTruthy();
    rerender(<PageActionBlock request={request} state={ok({ empty: false, count: 5 })} />);
    expect(screen.getByText('page_action.done_count')).toBeTruthy();
  });

  it('shows a window as a range and keeps interface hints to itself', () => {
    render(<PageActionBlock request={request} />);
    expect(screen.getByText('now-6h → now')).toBeTruthy();
    expect(screen.queryByText('group by env')).toBeNull();
  });
});
