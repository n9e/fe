/** @jest-environment jsdom */
import React from 'react';
import { act, render } from '@testing-library/react';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import { message } from 'antd';
import RuleViewSelect from './index';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('antd', () => ({ Form: ({ children }: React.PropsWithChildren<{}>) => children, message: { warning: jest.fn(), info: jest.fn() } }));
jest.mock('@/App', () => ({
  CommonStateContext: require('react').createContext({
    businessGroup: { key: 'group,group,42' },
    businessGroupOnChange: jest.fn(),
    busiGroups: [{ id: 42 }],
    datasourceList: [
      { id: 7, plugin_type: 'prometheus' },
      { id: 8, plugin_type: 'loki' },
    ],
    datasourceCateOptions: [
      { value: 'prometheus', alertRule: true },
      { value: 'loki', alertRule: true },
    ],
  }),
}));
type Props = React.ComponentProps<typeof RuleViewSelect>;
type Snapshot = { businessGroupKey: string; businessGroupSearch?: string; filters: Props['filters'] };
let mockView: {
  oldFilterValues: Snapshot;
  normalizeForComparison: (data: Snapshot) => Snapshot;
  getFilterValues: () => Snapshot;
  beforeSelect: (data: Snapshot) => boolean;
  onSelect: (data: Partial<Snapshot>) => void;
};
jest.mock('@/components/ViewSelect', () => (props: typeof mockView) => {
  mockView = props;
  return null;
});

function setup(page: Props['page'], gids = '42', publicGroups?: Props['publicGroups']) {
  const history = createMemoryHistory({ initialEntries: [page + '?page=3&keep=1#list'] });
  const group = { gids, localeKey: 'test-group', setGids: jest.fn() };
  const onApply = jest.fn();
  const filters = { keyword: 'CPU', disabled: 0 as const, datasourceIds: [7], severities: undefined };
  render(
    <Router history={history}>
      <RuleViewSelect publicGroups={publicGroups} page={page} group={group} filters={filters} onApply={onApply} />
    </Router>,
  );
  return { history, group, onApply };
}

it('round trips a nested parent with a single child and keeps unrelated URL parameters', () => {
  const { history, group, onApply } = setup('/alert-rules');
  const snapshot = mockView.getFilterValues();
  expect(snapshot).toStrictEqual({ businessGroupKey: 'group,group,42', filters: { keyword: 'CPU', disabled: 0, datasourceIds: [7] } });
  expect(mockView.beforeSelect(snapshot)).toBe(true);
  act(() => mockView.onSelect(snapshot));
  expect(group.setGids).toHaveBeenCalledWith('42');
  expect(localStorage.getItem(group.localeKey)).toBe('42');
  expect(history.location).toMatchObject({ search: '?ids=42&isLeaf=false&keep=1', hash: '#list' });
  expect(onApply).toHaveBeenCalledWith(snapshot.filters);
});

it('clears filters without changing the all-groups selection', () => {
  const { group, onApply } = setup('/alert-mutes', '-2');
  expect(mockView.getFilterValues().businessGroupKey).toBe('group,-2');
  act(() => mockView.onSelect({}));
  expect(group.setGids).not.toHaveBeenCalled();
  expect(onApply).toHaveBeenCalledWith({});
});

it.each([
  ['/alert-rules', [-999, 7], true],
  ['/alert-mutes', [-999], false],
  ['/alert-mutes', [7, 8], true],
  ['/alert-subscribes', [7, 8], true],
  ['/alert-subscribes', [7, 99], false],
] as const)('checks available data sources on %s for %j', (page, ids, allowed) => {
  setup(page);
  expect(mockView.beforeSelect({ businessGroupKey: '42', filters: { datasourceIds: [...ids] } })).toBe(allowed);
  expect(message.warning).toHaveBeenCalledTimes(allowed ? 0 : 1);
});

it('rejects public dashboard views without public access', () => {
  setup('/dashboards');
  expect(mockView.beforeSelect({ businessGroupKey: 'group,-1', filters: { publicGroupIds: [] } })).toBe(false);
});

it('validates public groups against the public list and clears the additional filter', () => {
  const { onApply } = setup('/dashboards', '-1', [{ id: 84 }]);
  expect(mockView.getFilterValues().businessGroupKey).toBe('group,-1');
  expect(mockView.beforeSelect({ businessGroupKey: 'group,-1', filters: { publicGroupIds: [84] } })).toBe(true);
  expect(mockView.beforeSelect({ businessGroupKey: 'group,-1', filters: { publicGroupIds: [84, 99] } })).toBe(false);
  act(() => mockView.onSelect({}));
  expect(onApply).toHaveBeenCalledWith({ publicGroupIds: [] });
});

it.each([
  ['42', { keyword: 123 }],
  ['42', { keyword: null }],
  ['42', []],
  ['42', 'invalid'],
  ['42', { publicGroupIds: [84] }],
  ['group,-2', { publicGroupIds: '84' }],
  ['group,-1', { publicGroupIds: ['84'] }],
  ['group,-1', { publicGroupIds: null }],
] as const)('rejects malformed dashboard filters for %s with %j', (businessGroupKey, filters) => {
  setup('/dashboards', '42', [{ id: 84 }]);
  expect(mockView.beforeSelect({ businessGroupKey, filters } as unknown as Snapshot)).toBe(false);
  expect(message.warning).toHaveBeenCalledWith('invalid_view_filters');
});

it('ignores the saved group search when rendered without a search provider', () => {
  setup('/alert-rules');
  const saved = mockView.getFilterValues();
  expect(mockView.normalizeForComparison(saved)).toStrictEqual(mockView.oldFilterValues);
  expect(mockView.normalizeForComparison({ ...saved, businessGroupSearch: 'payments' })).toStrictEqual(mockView.oldFilterValues);
  expect(mockView.normalizeForComparison({ ...saved, filters: { keyword: 'Memory' } })).not.toEqual(mockView.oldFilterValues);
});

it.each(['loading', 'failed'] as const)('defers only public views needing group validation while groups are %s', (status) => {
  const { group, onApply } = setup('/dashboards', '42', status);
  expect(mockView.beforeSelect({ businessGroupKey: 'group,-1', filters: { publicGroupIds: [84] } })).toBe(false);
  if (status === 'loading') expect(message.info).toHaveBeenCalledWith('public_groups_loading');
  else expect(message.warning).toHaveBeenCalledWith('public_groups_failed');
  expect(message.warning).not.toHaveBeenCalledWith('rule_view_unavailable');
  expect(group.setGids).not.toHaveBeenCalled();
  expect(onApply).not.toHaveBeenCalled();
  expect(mockView.beforeSelect({ businessGroupKey: 'group,-1', filters: { publicGroupIds: [] } })).toBe(true);
  expect(mockView.beforeSelect({ businessGroupKey: '42', filters: {} })).toBe(true);
});

it('distinguishes an empty loaded group list from a pending request', () => {
  setup('/dashboards', '42', []);
  expect(mockView.beforeSelect({ businessGroupKey: 'group,-1', filters: { publicGroupIds: [84] } })).toBe(false);
  expect(message.warning).toHaveBeenCalledWith('rule_view_unavailable');
});
