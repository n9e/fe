/** @jest-environment jsdom */

import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import Title from './Title';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (value: string) => value, i18n: { language: 'zh-CN' } }) }));
jest.mock('@/App', () => {
  const React = require('react');
  return {
    CommonStateContext: React.createContext({ siteInfo: {} }),
  };
});
jest.mock('@/components/TimeRangePicker', () => ({
  RefreshToolbar: ({ children }) => <>{children}</>,
  TimeRangePickerWithRefresh: ({ refreshMode }) => <div data-testid='time-range-picker' data-mode={refreshMode} />,
  timeRangeUnix: jest.fn(),
}));
jest.mock('@/services/dashboardV2', () => ({ getBusiGroupsDashboards: jest.fn(), updateDashboard: jest.fn(), updateDashboardConfigs: jest.fn() }));
jest.mock('@/components/AiChatNG/FlashAiButton', () => ({ AiButton: ({ queryAction }) => <div data-testid='ai-variables'>{JSON.stringify(queryAction.param.variables)}</div> }));
jest.mock('@/components/AiChatNG/recommend', () => ({ getDashboardDetailPrompts: () => [] }));
jest.mock('../globalState', () => ({ useGlobalState: () => [[{ name: 'native', value: 'original' }]] }));
jest.mock('../DashboardLinks', () => () => null);
jest.mock('../config', () => ({ AddPanelIcon: () => null }));
jest.mock('../Renderer/registry/panelTypes', () => ({ visualizations: [] }));
jest.mock('../List/FormModal', () => () => null);
jest.mock('../List/ImportGrafanaURLFormModal', () => () => null);
jest.mock('../List/SharingLinkModal', () => () => null);
jest.mock('./utils', () => ({ goBack: jest.fn(), dashboardTimeCacheKey: 'dashboard-timeRangePicker-value' }));
jest.mock('../Panels/utils', () => ({ isValidPanelConfig: jest.fn() }));

function renderTitle(overrides: Partial<React.ComponentProps<typeof Title>> = {}) {
  render(
    <MemoryRouter initialEntries={[overrides.fullscreenHeaderOnly ? '/dashboards/1?viewMode=fullscreen&__show_header=true' : '/dashboards/1']}>
      <Title
        dashboard={{ id: 1, name: 'CPU Overview', configs: {} } as never}
        setDashboardLinks={jest.fn()}
        handleUpdateDashboardConfigs={jest.fn()}
        range={{ start: 'now-1h', end: 'now' }}
        setRange={jest.fn()}
        timezone='Asia/Shanghai'
        setTimezone={jest.fn()}
        setIntervalSeconds={jest.fn()}
        onAddPanel={jest.fn()}
        onImportPanel={jest.fn()}
        isPreview={false}
        isBuiltin={false}
        isAuthorized
        onToggleFullscreen={jest.fn()}
        editable
        allowedLeave
        hasUnsavedChanges={false}
        saving={false}
        onSave={jest.fn()}
        routerPromptRef={{ current: { showPrompt: jest.fn() } } as never}
        {...overrides}
      />
    </MemoryRouter>,
  );
}

test('fullscreen header only renders the dashboard title and time range picker', () => {
  renderTitle({ fullscreenHeaderOnly: true });
  expect(screen.getByText('CPU Overview')).toBeInTheDocument();
  expect(screen.getByTestId('time-range-picker')).toBeInTheDocument();
  expect(screen.queryByText('add_panel')).not.toBeInTheDocument();
  expect(screen.queryByText('common:btn.edit')).not.toBeInTheDocument();
});

test('passes Grafana selections to AI and delegates only the timer to Grafana', () => {
  const iframeVariables = [{ name: 'host', value: ['a', 'b'] }];
  renderTitle({ dashboard: { id: 1, configs: { mode: 'iframe', showTimePicker: true } } as never, iframeVariables });
  expect(screen.getByTestId('ai-variables').textContent).toBe(JSON.stringify(iframeVariables));
  expect(screen.getByTestId('time-range-picker')).toHaveAttribute('data-mode', 'external');
});

test('uses the native variables and refresh timer by default', () => {
  renderTitle();
  expect(screen.getByTestId('ai-variables').textContent).toBe(JSON.stringify([{ name: 'native', value: 'original' }]));
  expect(screen.getByTestId('time-range-picker')).not.toHaveAttribute('data-mode');
});
