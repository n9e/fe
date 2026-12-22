/** @jest-environment jsdom */
import { renderHook } from '@testing-library/react';
import type { FormInstance } from 'antd/lib/form/Form';
import type { AiQueryDockOptions } from '@/components/AiQueryDock/useAiQueryDock';
import type { FormQuerySnapshot } from '@/components/AiQueryDock/useFormQueryControl';
import { useDorisAiDock } from './aiDock';

let mockOptions: AiQueryDockOptions<FormQuerySnapshot>;
jest.mock('@/components/AiQueryDock/useAiQueryDock', () => ({
  useAiQueryDock: (_, options) => {
    mockOptions = options;
    return {};
  },
}));
jest.mock('@/pages/logExplorer/constants', () => ({ NAME_SPACE: 'log_explorer' }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

function setup(syntax = 'query') {
  const query = { syntax, database: 'db', table: 'events', time_field: 'ts', defaultSearchField: undefined as string | undefined };
  const form = { getFieldValue: (path) => (path === 'query' ? query : query[path[1]]) } as FormInstance;
  renderHook(() => useDorisAiDock({ form, syntax, datasourceValue: 7, indexData: [], commit: jest.fn() }));
  const guard = mockOptions.getControl()!.guardFill!;
  const params = () => mockOptions.pageParams!().query_parameters;
  return { query, guard, params };
}

it('reads the current default field at send time and rejects bare terms after it is cleared', () => {
  const { query, guard, params } = setup();
  expect(params()).not.toHaveProperty('defaultSearchField');
  expect(guard('fee', {})).toBe('query_error.hint');
  query.defaultSearchField = 'title';
  expect(params()).toMatchObject({ defaultSearchField: 'title' });
  expect(guard('fee', { database: 'db', table: 'events' })).toBeUndefined();
  expect(guard('fee', { table: 'other' })).toBe('query_error.hint');
  expect(guard('fee', { database: 'other' })).toBe('query_error.hint');
  query.defaultSearchField = undefined;
  expect(params()).not.toHaveProperty('defaultSearchField');
  expect(guard('超时', {})).toBe('query_error.hint');
});

it('leaves field expressions and match-all queries to Doris', () => {
  const { guard } = setup();
  for (const statement of ['title:fee OR description:fee', 'status=500', 'latency>100', 'labels.app:"fee"', '*']) {
    expect(guard(statement, {})).toBeUndefined();
  }
});

it('keeps search defaults and keyword checks out of SQL mode', () => {
  const { query, guard, params } = setup('sql');
  query.defaultSearchField = 'title';
  expect(params()).not.toHaveProperty('defaultSearchField');
  expect(guard('fee', {})).toBeUndefined();
});
