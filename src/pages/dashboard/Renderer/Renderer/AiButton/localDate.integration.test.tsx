/** @jest-environment jsdom */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import moment from 'moment';

import AiButton from './index';
import { createDashboardRuntimeStore, DashboardRuntimeProvider } from '@/pages/dashboard/globalState';
import type { IPanel } from '@/pages/dashboard/types';

const mockOpen = jest.fn();
jest.mock('@/utils/constant', () => ({ IS_ENT: false, DatasourceCateEnum: { prometheus: 'prometheus' } }));
jest.mock('@/utils/momentLocale', () => ({}));
jest.mock('@/components/TimeRangePicker', () => ({ parseRange: jest.requireActual('@/components/TimeRangePicker/utils').parseRange }));
jest.mock('@/pages/dashboard/utils', () => ({ getDefaultStepByTime: () => 15 }));
jest.mock('@/components/AiChatNG/FlashAiButton', () => ({
  useAiChatOpenWithPrompt: (prompt: string) => () => mockOpen(prompt),
}));
jest.mock('@/components/AiChat/images/ai-chat/ai_chat_icon.svg', () => ({ __esModule: true, default: 'ai.svg' }));

test('sends local dates and dashboard variables, then updates them with the dashboard range', () => {
  const store = createDashboardRuntimeStore();
  // Construct local times so the same assertion verifies the browser-local contract in different TZ runs.
  const start = moment([2026, 11, 1, 8, 0, 0, 123]);
  const end = moment([2026, 11, 1, 9, 0, 0, 987]);
  store.setGlobalState('range', { start, end });
  store.setGlobalState('variablesWithOptions', [{ name: 'host', value: 'web-1', type: 'custom', definition: '', datasource: { cate: 'prometheus' } }]);
  const panel = {
    id: 'ai-local',
    type: 'aiButton',
    name: '',
    description: '',
    targets: [],
    options: {},
    overrides: [],
    layout: { h: 2, w: 4, x: 0, y: 0, i: 'ai-local' },
    custom: { style: 'antd', text: 'Analyze', prompt: '$host: ${__from_date_local} - ${__to_date_local} / ${__from_date_iso}' },
  } satisfies IPanel;
  render(
    <DashboardRuntimeProvider store={store}>
      <AiButton values={panel} series={[]} />
    </DashboardRuntimeProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));
  expect(mockOpen).toHaveBeenLastCalledWith(`web-1: 2026-12-01 08:00:00 - 2026-12-01 09:00:00 / ${start.toISOString()}`);
  act(() => {
    store.setGlobalState('range', { start: start.clone().subtract(1, 'hour'), end });
    store.setGlobalState('variablesWithOptions', [{ name: 'host', value: 'web-2', type: 'custom', definition: '', datasource: { cate: 'prometheus' } }]);
  });
  fireEvent.click(screen.getByRole('button', { name: 'Analyze' }));
  expect(mockOpen).toHaveBeenLastCalledWith(`web-2: 2026-12-01 07:00:00 - 2026-12-01 09:00:00 / ${start.clone().subtract(1, 'hour').toISOString()}`);
});
