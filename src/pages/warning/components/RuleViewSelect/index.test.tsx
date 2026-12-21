/** @jest-environment jsdom */
import React from 'react';
import { act, render } from '@testing-library/react';
import { Router } from 'react-router-dom';
import { createMemoryHistory } from 'history';
import { message } from 'antd';
import RuleViewSelect from './index';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('antd', () => ({ Form: ({ children }: React.PropsWithChildren<{}>) => children, message: { warning: jest.fn() } }));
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
type Snapshot = { businessGroupKey: string; filters: Props['filters'] };
let mockView: { getFilterValues: () => Snapshot; beforeSelect: (data: Snapshot) => boolean; onSelect: (data: Partial<Snapshot>) => void };
jest.mock('@/components/ViewSelect', () => (props: typeof mockView) => {
  mockView = props;
  return null;
});

function setup(page: Props['page'], gids = '42') {
  const history = createMemoryHistory({ initialEntries: [page + '?page=3&keep=1#list'] });
  const group = { gids, localeKey: 'test-group', setGids: jest.fn() };
  const onApply = jest.fn();
  const filters = { keyword: 'CPU', disabled: 0 as const, datasourceIds: [7], severities: undefined };
  render(
    <Router history={history}>
      <RuleViewSelect page={page} group={group} filters={filters} onApply={onApply} />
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
