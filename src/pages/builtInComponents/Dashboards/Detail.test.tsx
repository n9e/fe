/** @jest-environment jsdom */
import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Detail from './Detail';
import DashboardDetail from '@/pages/dashboard/Detail/Detail';
import HeaderActions from './HeaderActions';

jest.mock('@/pages/dashboard/Detail/Detail', () => ({ __esModule: true, default: jest.fn(() => null) }));
jest.mock('./HeaderActions', () => ({ __esModule: true, default: jest.fn(() => null) }));

test.each(['1717556327133348000', '1717556327116137000', '1717556327107424000', '9007199254740993'])('preserves UUID %s for dashboard loading and header actions', (uuid) => {
  render(
    <MemoryRouter initialEntries={[`/components/dashboard/detail?__uuid__=${uuid}`]}>
      <Detail />
    </MemoryRouter>,
  );
  const props = (DashboardDetail as jest.Mock).mock.calls.slice(-1)[0][0];
  expect(props.builtinParams).toBe(uuid);
  expect(props.headerLeadingActions.type).toBe(HeaderActions);
  expect(props.headerLeadingActions.props.uuid).toBe(uuid);
});
