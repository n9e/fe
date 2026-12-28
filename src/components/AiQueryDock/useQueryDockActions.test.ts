/** @jest-environment jsdom */
import { act, renderHook } from '@testing-library/react';
import type { ActionRunContext, UIAction } from '@flashcatcloud/ai-kit/actions';
import { useQueryDockActions, QueryDockActionsOptions, QueryDockAction } from './useQueryDockActions';

const registered = new Map<string, UIAction<any>>();
let feedback: ActionRunContext['feedback'];
let runtimeAbort: AbortController;
let runtimeFailureStatus = 'failed';
jest.mock('@/components/AiChatNG/uiActionRuntime', () => ({
  uiActionRuntime: {
    register: (actions: UIAction<any>[]) => {
      actions.forEach((action) => registered.set(action.name, action));
      return () =>
        actions.forEach((action) => {
          if (registered.get(action.name) === action) registered.delete(action.name);
        });
    },
    execute: async (call) => {
      try {
        const result = await registered.get(call.name)!.run(call.args, { callId: call.callId, signal: runtimeAbort.signal, feedback });
        return { ok: true, status: 'ok', action: call.name, result };
      } catch (error) {
        return { ok: false, status: runtimeFailureStatus, action: call.name, message: String(error) };
      }
    },
  },
}));
const action: QueryDockAction = {
  name: 'set_metric_query',
  argument: 'promql',
  language: 'PromQL expression',
  followUpExample: '改成按 env 分组取平均',
  page: { title: 'Metric explorer', summary: 'One query panel.' },
};
const request = { call_id: 'call-1', name: 'set_metric_query', args: { promql: 'up' } };
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
function setup() {
  let revision = 0;
  const snapshot = { query: 'draft', submitted: 'previous', range: { start: 'now-1h', end: 'now' }, timestamp: 123 };
  const box = {
    snapshot: () => snapshot,
    revision: () => revision,
    fill: jest.fn(),
    run: jest.fn().mockResolvedValue({ empty: false }),
    restore: jest.fn(),
    queryInput: () => document.createElement('div'),
    queryButton: () => document.createElement('button'),
  };
  const props = { enabled: true, datasourceValue: 1, getControl: () => box, action };
  const view = renderHook((p: QueryDockActionsOptions<typeof snapshot>) => useQueryDockActions(p), { initialProps: props });
  let scope!: ReturnType<typeof view.result.current.prepareTurn>;
  act(() => {
    scope = view.result.current.prepareTurn();
  });
  return {
    ...view,
    props,
    box,
    snapshot,
    scope,
    edit: () => {
      revision++;
    },
  };
}
beforeEach(() => {
  registered.clear();
  runtimeFailureStatus = 'failed';
  runtimeAbort = new AbortController();
  feedback = {
    reveal: jest.fn().mockResolvedValue(undefined),
    highlight: jest.fn(),
    moveCursor: jest.fn().mockResolvedValue(undefined),
    click: jest.fn().mockResolvedValue(undefined),
    setControlledRegion: jest.fn(),
    clear: jest.fn(),
  };
});

it('waits for the actual query result before reporting completion', async () => {
  const { result, scope, box } = setup();
  const pending = deferred<{ empty: boolean }>();
  box.run.mockReturnValue(pending.promise);
  let execution!: ReturnType<typeof scope.executePageAction>;
  await act(async () => {
    execution = scope.executePageAction(request);
  });
  expect(result.current.progress.phase).toBe('querying');
  await act(async () => {
    pending.resolve({ empty: false });
    await execution;
  });
  expect(result.current.progress.phase).toBe('success');
  expect(box.fill).toHaveBeenCalledWith('up', undefined);
});
it('distinguishes empty results and query errors from success', async () => {
  const { result, scope, box } = setup();
  box.run.mockResolvedValue({ empty: true });
  await act(async () => {
    await scope.executePageAction(request);
  });
  expect(result.current.progress.phase).toBe('empty');
  let next!: typeof scope;
  act(() => {
    next = result.current.prepareTurn();
  });
  box.run.mockRejectedValue(new Error('query unavailable'));
  await act(async () => {
    await next.executePageAction({ ...request, call_id: 'call-2' });
  });
  expect(result.current.progress.phase).toBe('failed');
  expect(result.current.progress.message).toContain('query unavailable');
});
it("passes the model's follow-up hint along with a delivered result", async () => {
  const { result, scope, box } = setup();
  box.run.mockResolvedValue({ empty: false, count: 8 });
  await act(async () => {
    await scope.executePageAction({ ...request, args: { promql: 'up', follow_up: ' 改成按 env 分组取平均 ' } });
  });
  expect(result.current.progress).toEqual({ phase: 'success', stage: 'queried', count: 8, followUp: '改成按 env 分组取平均' });
});
it('resets the status for a new conversation but keeps undo for what was written', async () => {
  const { result, scope, box } = setup();
  box.run.mockResolvedValue({ empty: false });
  await act(async () => {
    await scope.executePageAction(request);
  });
  expect(result.current.canUndo).toBe(true);
  act(() => result.current.reset());
  expect(result.current.progress).toEqual({ phase: 'idle' });
  expect(result.current.canUndo).toBe(true);
});
it('preserves a late answer as unapplied when the user edits the draft', async () => {
  const { result, scope, box, edit } = setup();
  edit();
  await act(async () => {
    await scope.executePageAction(request);
  });
  expect(box.fill).not.toHaveBeenCalled();
  expect(result.current.progress.phase).toBe('changed');
});
it('does not apply an old answer to a newly selected data source', async () => {
  const { scope, box, rerender, props, result } = setup();
  rerender({ ...props, datasourceValue: 2 });
  await act(async () => {
    await scope.executePageAction(request);
  });
  expect(box.fill).not.toHaveBeenCalled();
  expect(result.current.progress.phase).toBe('changed');
});
it('checks context again after the cursor moves', async () => {
  const { scope, box, edit, result } = setup();
  (feedback.moveCursor as jest.Mock).mockImplementation(async () => {
    edit();
  });
  await act(async () => {
    await scope.executePageAction(request);
  });
  expect(box.fill).not.toHaveBeenCalled();
  expect(result.current.progress.phase).toBe('changed');
});
it('stopping before fill prevents every mutation', async () => {
  const { scope, box, result } = setup();
  (feedback.moveCursor as jest.Mock).mockImplementation(async () => {
    scope.cancel();
  });
  await act(async () => {
    await scope.executePageAction(request);
  });
  expect(box.fill).not.toHaveBeenCalled();
  expect(box.run).not.toHaveBeenCalled();
  expect(result.current.progress).toMatchObject({ phase: 'stopped', stage: 'unchanged' });
});
it('stopping after fill prevents the query and keeps undo available', async () => {
  const { scope, box, result, snapshot } = setup();
  (feedback.click as jest.Mock).mockImplementation(async () => {
    scope.cancel();
  });
  await act(async () => {
    await scope.executePageAction(request);
  });
  expect(box.fill).toHaveBeenCalled();
  expect(box.run).not.toHaveBeenCalled();
  expect(result.current.progress).toMatchObject({ phase: 'stopped', stage: 'filled' });
  act(() => result.current.undo());
  expect(box.restore).toHaveBeenCalledWith(snapshot);
});
it('restores the expression and time snapshot from immediately before the latest action', async () => {
  const { scope, result, box, snapshot } = setup();
  await act(async () => {
    await scope.executePageAction({ ...request, args: { promql: 'up', time_range: { start: 'now-6h', end: 'now' } } });
  });
  expect(box.fill).toHaveBeenCalledWith('up', { start: 'now-6h', end: 'now' });
  expect(result.current.canUndo).toBe(true);
  act(() => result.current.undo());
  expect(box.restore).toHaveBeenCalledWith(snapshot);
  expect(result.current.canUndo).toBe(false);
  expect(result.current.progress.phase).toBe('undone');
});
it('undoes back to before the first write when one question takes several', async () => {
  const { scope, result, box, snapshot } = setup();
  let current = { ...snapshot };
  box.snapshot = () => current;
  const before = current;
  await act(async () => {
    await scope.executePageAction(request);
  });
  // The model saw the first result and refined the query within the same turn.
  current = { ...snapshot, query: 'up' };
  await act(async () => {
    await scope.executePageAction({ ...request, call_id: 'call-2', args: { promql: 'up{job="node"}' } });
  });
  expect(box.fill).toHaveBeenCalledTimes(2);
  act(() => result.current.undo());
  expect(box.restore).toHaveBeenCalledWith(before);
});
it('closing or unmounting cancels an in-flight action before it can fill', async () => {
  const { scope, box, rerender, props } = setup();
  const move = deferred<void>();
  (feedback.moveCursor as jest.Mock).mockReturnValue(move.promise);
  let execution!: ReturnType<typeof scope.executePageAction>;
  await act(async () => {
    execution = scope.executePageAction(request);
  });
  rerender({ ...props, enabled: false });
  await act(async () => {
    move.resolve();
    await execution;
  });
  expect(box.fill).not.toHaveBeenCalled();
});
it('refuses blank expressions without losing the original draft', async () => {
  const { scope, box } = setup();
  await act(async () => {
    await scope.executePageAction({ ...request, args: { promql: '  ' } });
  });
  expect(box.fill).not.toHaveBeenCalled();
});

it('reports a runtime timeout as a query failure rather than a user stop', async () => {
  const { scope, result } = setup();
  runtimeFailureStatus = 'timeout';
  (feedback.moveCursor as jest.Mock).mockImplementation(async () => {
    runtimeAbort.abort();
  });
  let outcome;
  await act(async () => {
    outcome = await scope.executePageAction(request);
  });
  expect(outcome.status).toBe('timeout');
  expect(result.current.progress).toMatchObject({ phase: 'failed', message: 'dock.timeout' });
});
it('removes undo when the user changes query context', async () => {
  const { scope, result } = setup();
  await act(async () => {
    await scope.executePageAction(request);
  });
  expect(result.current.canUndo).toBe(true);
  act(() => result.current.invalidateUndo());
  expect(result.current.canUndo).toBe(false);
});
it('declares the tool and reads the statement under the names the action gives', async () => {
  const sql: QueryDockAction = { ...action, name: 'set_sql_query', argument: 'sql', language: 'SQL statement' };
  const { result, box, rerender, props } = setup();
  rerender({ ...props, action: sql });
  // Re-declaring the action ends the turn it was prepared under.
  let scope!: ReturnType<typeof result.current.prepareTurn>;
  act(() => {
    scope = result.current.prepareTurn();
  });
  expect(registered.has('set_sql_query')).toBe(true);
  expect(registered.get('set_sql_query')!.inputSchema).toMatchObject({ required: ['sql'], properties: { sql: { type: 'string' } } });
  let outcome;
  await act(async () => {
    outcome = await scope.executePageAction({ ...request, name: 'set_sql_query', args: { sql: 'select 1' } });
  });
  expect(box.fill).toHaveBeenCalledWith('select 1', undefined);
  expect(outcome.result).toMatchObject({ sql: 'draft', datasource_id: 1 });
});
it('refuses invalid proposals before replacing the draft or running a query', async () => {
  const { result, scope, box } = setup();
  const guardFill = jest.fn(() => 'invalid statement');
  Object.assign(box, { guardFill });
  await act(async () => {
    await scope.executePageAction(request);
  });
  expect(guardFill).toHaveBeenCalledWith('up', {});
  expect(box.fill).not.toHaveBeenCalled();
  expect(box.run).not.toHaveBeenCalled();
  expect(result.current.canUndo).toBe(false);
  expect(result.current.progress).toMatchObject({ phase: 'failed', stage: 'unchanged', message: expect.stringContaining('invalid statement') });
});
it('passes the settings the action declares along with the statement', async () => {
  const search: QueryDockAction = {
    ...action,
    name: 'set_log_search',
    argument: 'query',
    settings: [{ name: 'table', description: 'The table to search.' }],
  };
  const { result, box, rerender, props } = setup();
  rerender({ ...props, action: search });
  let scope!: ReturnType<typeof result.current.prepareTurn>;
  act(() => {
    scope = result.current.prepareTurn();
  });
  expect(registered.get('set_log_search')!.inputSchema).toMatchObject({ properties: { table: { type: 'string' } } });
  await act(async () => {
    await scope.executePageAction({ ...request, name: 'set_log_search', args: { query: 'level:error', table: ' access_log ' } });
  });
  expect(box.fill).toHaveBeenCalledWith('level:error', undefined, { table: 'access_log' });
});

it('leaves the new conversation blank while the query of the old one is still settling', async () => {
  const { result, box, scope } = setup();
  const running = deferred<{ empty: boolean }>();
  box.run.mockReturnValue(running.promise);
  let outcome!: Promise<unknown>;
  await act(async () => {
    outcome = scope.executePageAction(request);
    await Promise.resolve();
  });
  act(() => result.current.reset());
  await act(async () => {
    running.resolve({ empty: false });
    await outcome;
  });
  expect(result.current.progress).toEqual({ phase: 'idle' });
});

it('lets the assistant try another statement after one ran out of time', async () => {
  const { result, scope, box } = setup();
  runtimeFailureStatus = 'timeout';
  box.run.mockImplementationOnce(({ signal }: { signal: AbortSignal }) => new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')))));
  await act(async () => {
    const slow = scope.executePageAction(request);
    await Promise.resolve();
    await Promise.resolve();
    runtimeAbort.abort();
    expect(await slow).toMatchObject({ ok: false, status: 'timeout', guidance: expect.stringContaining('corrected statement') });
  });
  expect(result.current.progress).toMatchObject({ phase: 'failed', message: expect.stringContaining('timeout') });

  runtimeAbort = new AbortController();
  await act(async () => {
    expect(await scope.executePageAction({ ...request, call_id: 'call-2', args: { promql: 'up{job="a"}' } })).toMatchObject({ ok: true });
  });
  expect(result.current.progress.phase).toBe('success');
});
it('asks for a corrected statement when the query was refused', async () => {
  const { scope, box } = setup();
  box.run.mockRejectedValue(new Error('parse error'));
  await act(async () => {
    expect(await scope.executePageAction(request)).toMatchObject({
      status: 'failed',
      message: expect.stringContaining('parse error'),
      guidance: expect.stringContaining('corrected statement'),
    });
  });
});
it('ends the turn when the user rewrites the statement, not when they look around', async () => {
  const { result, box, snapshot } = setup();
  const stop = jest.fn();
  let scope!: ReturnType<typeof result.current.prepareTurn>;
  act(() => {
    scope = result.current.prepareTurn(stop);
  });
  box.fill.mockImplementation((query: string) => {
    snapshot.query = query;
  });
  await act(async () => {
    await scope.executePageAction(request);
  });
  await act(async () => result.current.invalidateUndo());
  expect(stop).not.toHaveBeenCalled();
  expect(result.current.progress.phase).toBe('success');

  await act(async () => {
    result.current.invalidateUndo();
    snapshot.query = 'up{job="mine"}';
  });
  expect(stop).toHaveBeenCalledTimes(1);
  expect(result.current.progress).toEqual({ phase: 'changed', stage: 'queried' });
});
it('tells the model how the query was run', async () => {
  const { scope, box } = setup();
  Object.assign(box, { describeRun: () => ({ unit: 'series', query_type: 'instant' }) });
  await act(async () => {
    expect(await scope.executePageAction(request)).toMatchObject({ result: { empty: false, unit: 'series', query_type: 'instant' } });
  });
});
it.each([
  ['stops', 'my own query', 1],
  ['goes on', undefined, 0],
])('%s when, before the assistant wrote anything, the box holds %s', async (_label, typed, stops) => {
  const { result, snapshot } = setup();
  const stop = jest.fn();
  act(() => {
    result.current.prepareTurn(stop);
  });
  await act(async () => {
    result.current.invalidateUndo();
    if (typed) snapshot.query = typed;
  });
  expect(stop).toHaveBeenCalledTimes(stops);
});
