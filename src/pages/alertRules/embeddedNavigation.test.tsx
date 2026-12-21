/** @jest-environment jsdom */
import React from 'react';
import { act, renderHook } from '@testing-library/react';
import { createMemoryHistory } from 'history';
import { Router } from 'react-router-dom';
import { useRuleReturn } from './useRuleReturn';

function openRule(embedded: boolean) {
  const history = createMemoryHistory({
    initialIndex: 2,
    initialEntries: [
      '/multi-dimension?q=nginx',
      { pathname: '/multi-dimension/topic/abc', search: '?tab=alerts&page=2&resourceGroup=7', state: { embeddedAlertFilter: { datasourceIds: [12], search: 'errors' } } },
      { pathname: '/alert-rules/edit/42', search: '?page=2', state: embedded ? { fromEmbeddedRules: true } : undefined },
    ],
  });
  const { result } = renderHook(useRuleReturn, { wrapper: ({ children }) => <Router history={history}>{children}</Router> });
  return { history, ...result.current };
}

it('routes back to the same embedded rules, page and filters without an extra history entry', () => {
  const { history, backPath, returnToList } = openRule(true);
  expect(backPath).toBeUndefined();
  expect(returnToList).toBeDefined();
  act(() => returnToList?.());
  expect(history.location).toMatchObject({
    pathname: '/multi-dimension/topic/abc',
    search: '?tab=alerts&page=2&resourceGroup=7',
    state: { embeddedAlertFilter: { datasourceIds: [12], search: 'errors' } },
  });
  expect(history.index).toBe(1);
});

it('keeps the normal back path when opened outside an embedded list', () => {
  const { backPath, returnToList } = openRule(false);
  expect(returnToList).toBeUndefined();
  expect(backPath).toBe('/alert-rules?page=2');
});
