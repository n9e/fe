/** @jest-environment jsdom */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import BusinessGroupSidebarHeader from '../SidebarHeader';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const headerProps = { title: '业务组', selection: '生产环境', onToggle: jest.fn() };

it('keeps the toggle before the mounted view in both states', () => {
  const headerExtra = <input aria-label='筛选视图' />;
  const header = (collapsed: boolean) => <BusinessGroupSidebarHeader {...headerProps} headerExtra={headerExtra} collapsed={collapsed} />;
  const { rerender } = render(header(false));
  const view = screen.getByRole('textbox');
  fireEvent.change(view, { target: { value: '生产环境的严重告警' } });
  const close = screen.getByRole('button', { name: 'sidebar.collapse' });
  expect(view.previousElementSibling).toBe(close);
  close.focus();
  fireEvent.click(close);
  expect(headerProps.onToggle).toHaveBeenCalledTimes(1);

  rerender(header(true));
  expect(screen.getByRole('textbox')).toBe(view);
  expect(view.previousElementSibling).toBe(close);
  expect(screen.getByRole('button', { name: 'sidebar.expand' })).toBe(close);
  expect(document.activeElement).toBe(close);
  expect(view.parentElement?.nextElementSibling?.textContent).toBe('业务组');
  expect(screen.getByText('生产环境')).toBeTruthy();

  rerender(header(false));
  expect(document.activeElement).toBe(close);
  expect(screen.queryByText('生产环境')).toBeNull();
  expect(screen.getByDisplayValue('生产环境的严重告警')).toBe(view);
});

it('keeps the original header actions on pages without headerExtra', () => {
  render(<BusinessGroupSidebarHeader {...headerProps} collapsed={false} actions={<button>新增业务组</button>} />);
  expect(screen.getByText('业务组')).toBeTruthy();
  expect(screen.getAllByRole('button').map((button) => button.getAttribute('aria-label') || button.textContent)).toEqual(['新增业务组', 'sidebar.collapse']);
});
