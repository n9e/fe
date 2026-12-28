/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import AiQueryDock from './index';
import type { IAiChatProps, IAiChatTurn } from '@/components/AiChatNG/types';

// The dock is a shell around ChatPanel; the stub exposes what the shell
// passes in and lets a test drive turns the way the panel would.
jest.mock('@/utils', () => ({ copy2ClipBoard: jest.fn(() => true) }));
jest.mock('@/utils/constant', () => ({ IS_ENT: false }));
let panelProps: IAiChatProps | undefined;
jest.mock('@/components/AiChatNG', () => {
  const actual = jest.requireActual('@/components/AiChatNG/types');
  return {
    ...actual,
    ChatPanel: (props: IAiChatProps) => {
      if (!props) return null;
      panelProps = props;
      return (
        <div>
          {props.inputPrefix}
          <input aria-label='ask' placeholder={props.placeholder} />
          {props.inputSuffix}
          <div data-testid='list' hidden={props.collapsed} />
        </div>
      );
    },
  };
});

const turn = (over: Partial<IAiChatTurn['message']>, extra?: Partial<IAiChatTurn>): IAiChatTurn => ({
  phase: 'done',
  actionOutcome: over.response?.some((item) => item.content_type === 'page_action') ? { ok: true, status: 'ok', action: 'set_metric_query', result: { empty: false } } : undefined,
  message: { chat_id: 'c', seq_id: 1, query: { content: 'q', page_from: { url: '/x' } }, is_finish: true, response: [], ...over },
  ...extra,
});

// A delivery as the panel reports it: the action settles while the turn runs on, then the turn ends.
function deliver(over: Partial<IAiChatTurn['message']> = { response: [pageAction] }, result: { empty: boolean } = { empty: false }) {
  const actionOutcome = { ok: true, status: 'ok' as const, action: 'set_metric_query', result };
  act(() => panelProps!.onTurn!(turn({ response: [pageAction] }, { phase: 'running', actionOutcome })));
  act(() => panelProps!.onTurn!(turn(over, { actionOutcome })));
}

const pageAction = { content_type: 'page_action', content: '', param: { call_id: 'k1', name: 'set_metric_query', args: { promql: 'up' } } };
const reply = { content_type: 'markdown', content: 'Nothing reported in the last hour.', is_finish: true };

function renderDock(open = true) {
  const onClose = jest.fn();
  const view = render(<AiQueryDock open={open} pageFrom={{ url: '/metric/explorer' }} onClose={onClose} />);
  return { onClose, view };
}

beforeEach(() => {
  panelProps = undefined;
});

describe('AiQueryDock', () => {
  it('starts open with the first-question placeholder and nothing to report', () => {
    renderDock();
    expect(screen.getByText('dock.idle')).toBeTruthy();
    expect(screen.getByPlaceholderText('dock.placeholder_first')).toBeTruthy();
    expect(screen.getByTestId('list').hidden).toBe(false);
  });

  it('names the step while the assistant works, without forcing the list open', () => {
    renderDock();
    deliver();
    expect(screen.getByTestId('list').hidden).toBe(true);
    act(() => panelProps!.onTurn!(turn({ is_finish: false, cur_step: '查询指标序列' }, { phase: 'running' })));
    expect(screen.getByText(/查询指标序列/)).toBeTruthy();
    expect(screen.getByTestId('list').hidden).toBe(true);
  });

  it('closes the conversation only after the page query succeeds', () => {
    renderDock();
    act(() => panelProps!.onTurn!(turn({ is_finish: false }, { phase: 'running' })));
    deliver({ response: [{ content_type: 'tool_group', content: '', param: { items: [{ content: 'a' }, { content: 'b' }] } }, pageAction] });
    expect(screen.getByTestId('list').hidden).toBe(true);
    expect(screen.getByText('dock.success')).toBeTruthy();
    // Nothing on record as written to the page: there is nothing to refine yet.
    expect(screen.getByPlaceholderText('dock.placeholder_first')).toBeTruthy();
  });

  it("offers the model's follow-up hint as the next placeholder, and only after a delivery", () => {
    const { rerender } = render(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} progress={{ phase: 'success', followUp: '改成按 env 分组取平均' }} />);
    deliver();
    expect(screen.getByPlaceholderText('改成按 env 分组取平均')).toBeTruthy();

    rerender(
      <AiQueryDock
        open
        pageFrom={{ url: '/metric/explorer' }}
        onClose={jest.fn()}
        progress={{ phase: 'failed', message: 'query unavailable', followUp: '改成按 env 分组取平均' }}
      />,
    );
    expect(screen.getByPlaceholderText('dock.placeholder_follow_up')).toBeTruthy();
  });

  it('starts a fresh conversation on request, leaving the page to reset its own status', () => {
    const onNewConversation = jest.fn();
    render(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} onNewConversation={onNewConversation} progress={{ phase: 'success' }} />);
    expect(screen.queryByRole('button', { name: 'dock.new_conversation' })).toBeNull();
    act(() => panelProps!.onChatChange!({ chat_id: 'chat-9', title: '', last_update: 0 }));
    deliver();
    expect(panelProps!.chatId).toBe('chat-9');
    fireEvent.click(screen.getByRole('button', { name: 'dock.new_conversation' }));
    expect(onNewConversation).toHaveBeenCalledTimes(1);
    expect(panelProps!.chatId).toBeUndefined();
    expect(screen.getByPlaceholderText('dock.placeholder_first')).toBeTruthy();
    expect(screen.getByTestId('list').hidden).toBe(false);
    expect(screen.queryByRole('button', { name: 'dock.new_conversation' })).toBeNull();
  });

  it('says how many series came back, once delivered', () => {
    const { rerender } = render(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} />);
    act(() => panelProps!.onTurn!(turn({ response: [{ content_type: 'markdown', content: '按 ident 区分主机。' }, pageAction] })));
    rerender(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} progress={{ phase: 'success', count: 8 }} />);
    expect(screen.getByRole('status').textContent).toBe('dock.success_count');
  });

  it('lets the host choose what the composer suggests first', () => {
    render(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} placeholder='say it in SQL' />);
    expect(screen.getByPlaceholderText('say it in SQL')).toBeTruthy();
  });

  it('opens the conversation when the status text is clicked', () => {
    renderDock();
    deliver();
    expect(screen.getByTestId('list').hidden).toBe(true);
    fireEvent.click(screen.getByText('dock.success'));
    expect(screen.getByTestId('list').hidden).toBe(false);
  });

  it('stays open when the assistant asks something back instead', () => {
    const { view } = renderDock();
    act(() => panelProps!.onTurn!(turn({ response: [{ content_type: 'input_request', content: '哪个数据源？' }] })));
    expect(screen.getByTestId('list').hidden).toBe(false);
    expect(screen.getByText('dock.asked')).toBeTruthy();
    // Waiting on the user is not idle: the dot asks for attention.
    expect(view.container.querySelector('.ai-query-dock-status .bg-warning')).not.toBeNull();
    expect(screen.getByPlaceholderText('dock.placeholder_answer')).toBeTruthy();
  });

  it('does not reopen a manually collapsed list when the assistant asks back', () => {
    renderDock();
    act(() => panelProps!.onTurn!(turn({ response: [{ content_type: 'markdown', content: '找不到' }] })));
    fireEvent.click(screen.getByRole('button', { name: 'dock.collapse' }));
    expect(screen.getByTestId('list').hidden).toBe(true);
    act(() => panelProps!.onTurn!(turn({ response: [{ content_type: 'input_request', content: '哪个数据源？' }] })));
    expect(screen.getByTestId('list').hidden).toBe(true);
    expect(screen.getByText('dock.asked')).toBeTruthy();
  });

  it('reports a stopped turn without pretending it delivered', () => {
    renderDock();
    act(() => panelProps!.onTurn!(turn({ err_code: -2 }, { reason: 'stopped' })));
    expect(screen.getByText('dock.stopped')).toBeTruthy();
  });

  it('takes Esc in two steps: fold the conversation, then close the dock', () => {
    const { onClose } = renderDock();
    act(() => panelProps!.onTurn!(turn({ response: [{ content_type: 'markdown', content: '找不到' }] })));
    const root = screen.getByTestId('list').closest('[tabindex]')!;
    fireEvent.keyDown(root, { key: 'Escape' });
    expect(screen.getByTestId('list').hidden).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(root, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('lets the user reopen the conversation after it folded', () => {
    renderDock();
    deliver();
    fireEvent.click(screen.getByRole('button', { name: 'dock.expand' }));
    expect(screen.getByTestId('list').hidden).toBe(false);
    expect(screen.getByRole('button', { name: 'dock.collapse' })).toBeTruthy();
  });

  it('keeps one conversation across turns by remembering its id', () => {
    renderDock();
    act(() => panelProps!.onChatChange!({ chat_id: 'chat-9', title: '', last_update: 0 }));
    expect(panelProps!.chatId).toBe('chat-9');
  });

  it('keeps the conversation while closed and brings it back on reopen', () => {
    const { onClose, view } = renderDock();
    act(() => panelProps!.onChatChange!({ chat_id: 'chat-9', title: '', last_update: 0 }));
    view.rerender(<AiQueryDock open={false} pageFrom={{ url: '/metric/explorer' }} onClose={onClose} />);
    expect(screen.getByTestId('list').closest('[tabindex]')!.hasAttribute('hidden')).toBe(true);
    view.rerender(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={onClose} />);
    expect(panelProps!.chatId).toBe('chat-9');
  });

  it('lets only one dock be open on a page, since they share one action registry', () => {
    const closeFirst = jest.fn();
    const closeSecond = jest.fn();
    const { rerender } = render(
      <>
        <AiQueryDock open pageFrom={{ url: '/a' }} onClose={closeFirst} />
        <AiQueryDock open={false} pageFrom={{ url: '/b' }} onClose={closeSecond} />
      </>,
    );
    expect(closeFirst).not.toHaveBeenCalled();
    rerender(
      <>
        <AiQueryDock open pageFrom={{ url: '/a' }} onClose={closeFirst} />
        <AiQueryDock open pageFrom={{ url: '/b' }} onClose={closeSecond} />
      </>,
    );
    expect(closeFirst).toHaveBeenCalledTimes(1);
    expect(closeSecond).not.toHaveBeenCalled();
  });
});

it('keeps the list open when a delivered action has not completed', () => {
  renderDock();
  act(() => panelProps!.onTurn!(turn({ response: [pageAction] }, { actionOutcome: undefined })));
  expect(screen.getByTestId('list').hidden).toBe(false);
  expect(screen.queryByText('dock.success')).toBeNull();
});
it('collapses when the query the assistant ran returned data', () => {
  renderDock();
  act(() =>
    panelProps!.onTurn!(turn({ response: [pageAction] }, { phase: 'running', actionOutcome: { ok: true, status: 'ok', action: 'set_metric_query', result: { empty: false } } })),
  );
  // At once, while the assistant is still writing about it.
  expect(screen.getByTestId('list').hidden).toBe(true);
  expect(screen.getByText(/dock.reviewing/)).toBeTruthy();
});
it('points at a reply that came in while the conversation was folded, until it is read', () => {
  renderDock();
  deliver({ response: [reply] });
  fireEvent.click(screen.getByText('dock.view_reply'));
  expect(screen.getByTestId('list').hidden).toBe(false);
  expect(screen.queryByText('dock.view_reply')).toBeNull();
});
it('leaves a conversation the user reopened alone when the assistant finishes writing', () => {
  renderDock();
  const actionOutcome = { ok: true, status: 'ok' as const, action: 'set_metric_query', result: { empty: false } };
  act(() => panelProps!.onTurn!(turn({ response: [pageAction] }, { phase: 'running', actionOutcome })));
  fireEvent.click(screen.getByRole('button', { name: 'dock.expand' }));
  act(() => panelProps!.onTurn!(turn({ response: [reply] }, { actionOutcome })));
  expect(screen.getByTestId('list').hidden).toBe(false);
});
it('brings the conversation back when a later step of the turn finds nothing', () => {
  renderDock();
  const step = (empty: boolean) => ({ phase: 'running' as const, actionOutcome: { ok: true, status: 'ok' as const, action: 'set_metric_query', result: { empty } } });
  act(() => panelProps!.onTurn!(turn({ response: [pageAction] }, step(false))));
  act(() => panelProps!.onTurn!(turn({ response: [pageAction] }, step(true))));
  expect(screen.getByTestId('list').hidden).toBe(false);
});
it('stays open when the query came back empty, so the assistant can suggest the next step', () => {
  renderDock();
  deliver({ response: [reply] }, { empty: true });
  expect(screen.getByTestId('list').hidden).toBe(false);
});
it('shows the assistant still working after the page reported back', () => {
  render(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} progress={{ phase: 'empty', stage: 'queried' }} />);
  act(() => panelProps!.onTurn!(turn({ is_finish: false, response: [] }, { phase: 'running' })));
  expect(screen.queryByText('dock.empty')).toBeNull();
});
it.each([
  ['failed', { actionOutcome: { ok: false, status: 'failed' as const, action: 'set_metric_query', message: 'query unavailable' } }],
  ['declined', { actionOutcome: { ok: false, status: 'declined' as const, action: 'set_metric_query', message: 'context changed' } }],
  ['stopped', { actionOutcome: undefined, reason: 'stopped' as const }],
])('keeps the list open when a delivered action is %s', (_label, extra) => {
  renderDock();
  act(() => panelProps!.onTurn!(turn({ response: [pageAction] }, extra)));
  expect(screen.getByTestId('list').hidden).toBe(false);
});
it('shows the actual question, reopening a conversation that folded over data', () => {
  renderDock();
  deliver();
  act(() => panelProps!.onTurn!(turn({ response: [{ content_type: 'input_request', content: '', param: { question: 'Group by host or service?' } }] })));
  // The status stays one word; the question itself is the hover title.
  expect(screen.getByRole('status')).toHaveTextContent('dock.asked');
  expect(screen.getByRole('status')).toHaveAttribute('title', expect.stringContaining('Group by host or service'));
  expect(screen.getByTestId('list').hidden).toBe(false);
});
it.each(['success', 'empty'] as const)('lets a question outrank the %s result that led to it', (phase) => {
  render(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} progress={{ phase, stage: 'queried', count: 3, followUp: 'group by env' }} />);
  act(() => panelProps!.onTurn!(turn({ response: [{ content_type: 'input_request', content: '', param: { question: 'Group by host or service?' } }] })));
  expect(screen.getByRole('status')).toHaveTextContent('dock.asked');
  expect(screen.getByRole('status')).toHaveAttribute('title', expect.stringContaining('Group by host or service'));
  // Tab must not answer the question with the previous step's suggestion.
  expect(panelProps!.suggestion).toBeUndefined();
});
it('runs a progress line under the status only while working with the conversation folded', () => {
  const { container } = render(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} />);
  act(() => panelProps!.onTurn!(turn({ is_finish: false }, { phase: 'running' })));
  // Open, the conversation shows its own progress; the bar stays quiet.
  expect(container.querySelector('.ai-query-dock-progress')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'dock.collapse' }));
  expect(container.querySelector('.ai-query-dock-progress')).toBeTruthy();
  act(() => panelProps!.onTurn!(turn({ is_finish: true, response: [{ content_type: 'markdown', content: 'done' }] })));
  expect(container.querySelector('.ai-query-dock-progress')).toBeNull();
});

it('collapses a successful action even when the user opened the conversation while it was working', () => {
  renderDock();
  deliver();
  act(() => panelProps!.onTurn!(turn({ is_finish: false }, { phase: 'running' })));
  fireEvent.click(screen.getByRole('button', { name: 'dock.expand' }));
  deliver();
  expect(screen.getByTestId('list').hidden).toBe(true);
});
it('shows query failure details without collapsing', () => {
  render(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} progress={{ phase: 'failed', message: 'Backend unavailable' }} />);
  expect(screen.getByRole('status')).toHaveAttribute('title', expect.stringContaining('Backend unavailable'));
  expect(screen.getByTestId('list').hidden).toBe(false);
});
it('offers undo after a partial write and explains that no query ran', () => {
  const undo = jest.fn();
  render(<AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} progress={{ phase: 'stopped', stage: 'filled' }} canUndo onUndo={undo} />);
  expect(screen.getByText('dock.stopped_filled')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'dock.undo' }));
  expect(undo).toHaveBeenCalled();
});

it('collapses an explicitly expanded conversation after a successful follow-up action', () => {
  renderDock();
  deliver();
  fireEvent.click(screen.getByRole('button', { name: 'dock.expand' }));
  act(() => {
    panelProps!.prepareTurn?.();
  });
  deliver();
  expect(screen.getByTestId('list').hidden).toBe(true);
});
it('clears a recoverable transport error when the turn subsequently succeeds', () => {
  renderDock();
  act(() => panelProps!.onError!(new Error('Connection interrupted')));
  expect(screen.getByRole('status')).toHaveAttribute('title', expect.stringContaining('Connection interrupted'));
  deliver();
  expect(screen.getByRole('status').getAttribute('title') || '').not.toMatch(/Connection interrupted/);
  expect(screen.getByText('dock.success')).toBeTruthy();
});

it('names close as stop before the first message has arrived', () => {
  renderDock();
  act(() => panelProps!.onBusyChange!(true));
  expect(screen.getByRole('button', { name: 'dock.close_and_stop' })).toBeTruthy();
  act(() => panelProps!.onBusyChange!(false));
  expect(screen.getByRole('button', { name: 'dock.close' })).toBeTruthy();
});

it('folds on an outside click without closing or stopping the conversation', () => {
  const { onClose } = renderDock();
  act(() => panelProps!.onTurn!(turn({ is_finish: false }, { phase: 'running' })));
  fireEvent.click(screen.getByLabelText('ask'));
  expect(screen.getByTestId('list').hidden).toBe(false);
  fireEvent.click(document.body);
  expect(screen.getByTestId('list').hidden).toBe(true);
  expect(onClose).not.toHaveBeenCalled();
  expect(panelProps!.active).toBe(true);
  act(() => panelProps!.onTurn!(turn({ is_finish: false }, { phase: 'running' })));
  expect(screen.getByTestId('list').hidden).toBe(true);
});

it('uses the explorer skill for each new dock conversation', () => {
  renderDock();
  expect(panelProps!.initialSkill).toBe('explorer-query');
  act(() => panelProps!.onTurn!(turn({})));
  fireEvent.click(screen.getByRole('button', { name: 'dock.new_conversation' }));
  expect(panelProps!.initialSkill).toBe('explorer-query');
});

it('keeps sharing, named, behind the more menu without collapsing', async () => {
  renderDock();
  expect(screen.queryByRole('button', { name: 'history.more_actions' })).toBeNull();
  act(() => panelProps!.onChatChange!({ chat_id: 'share-chat', title: '', last_update: 0 }));
  act(() => panelProps!.onTurn!(turn({})));
  expect(screen.queryByRole('button', { name: 'history.share' })).toBeNull();
  expect(screen.queryByRole('menuitem', { name: 'history.share' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'history.more_actions' }));
  const share = await screen.findByRole('menuitem', { name: 'history.share' });
  expect(share).toHaveTextContent('history.share');
  expect(screen.getByTestId('list').hidden).toBe(false);
  fireEvent.click(share);
  expect(screen.getByTestId('list').hidden).toBe(false);
  await waitFor(() => expect(jest.requireMock('@/utils').copy2ClipBoard).toHaveBeenCalledWith(expect.stringContaining('ai_chat_share_id=share-chat&ai_chat_readonly=1'), true));
});

it('reports a follow-up as under way from the moment it is sent, not as the previous reply', () => {
  renderDock();
  act(() => panelProps!.onTurn!(turn({ response: [reply] })));
  expect(screen.getByRole('status')).toHaveTextContent('dock.replied');
  act(() => {
    panelProps!.prepareTurn?.();
    panelProps!.onBusyChange!(true);
  });
  expect(screen.getByRole('status')).toHaveTextContent('dock.understanding');
});

it('lets the user keep reading when a later step of the same turn also returns data', () => {
  renderDock();
  const step = { phase: 'running' as const, actionOutcome: { ok: true, status: 'ok' as const, action: 'set_metric_query', result: { empty: false } } };
  act(() => panelProps!.onTurn!(turn({ response: [pageAction] }, step)));
  fireEvent.click(screen.getByRole('button', { name: 'dock.expand' }));
  act(() => panelProps!.onTurn!(turn({ response: [pageAction] }, step)));
  expect(screen.getByTestId('list').hidden).toBe(false);
});
it('keeps the query result apart from a reply that was lost, and an undo after it', () => {
  const dock = (progress: React.ComponentProps<typeof AiQueryDock>['progress']) => (
    <AiQueryDock open pageFrom={{ url: '/metric/explorer' }} onClose={jest.fn()} progress={progress} />
  );
  const { rerender } = render(dock({ phase: 'success', count: 5 }));
  act(() => panelProps!.onTurn!(turn({ response: [pageAction] }, { reason: 'error' })));
  expect(screen.getByRole('status')).toHaveTextContent('dock.reply_failed');
  rerender(dock({ phase: 'undone' }));
  expect(screen.getByRole('status')).toHaveTextContent('dock.undone');
});
it('opens a folded conversation again when the reply fails, so the retry is in sight', () => {
  renderDock();
  deliver({}, { phase: 'running' });
  expect(screen.getByTestId('list').hidden).toBe(true);
  act(() => panelProps!.onTurn!(turn({ err_code: 500, err_msg: 'model timed out' }, { reason: 'error' })));
  expect(screen.getByTestId('list').hidden).toBe(false);
});
