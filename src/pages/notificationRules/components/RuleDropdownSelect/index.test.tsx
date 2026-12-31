/** @jest-environment jsdom */
import React from 'react';
import { Form } from 'antd';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import RuleDropdownSelect from './index';

jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string, options?: { total: number }) => (options ? `${key}:${options.total}` : key) }) }));
jest.mock('@/pages/notificationChannels/constants', () => ({ getNotificationChannelTypes: () => ({ chat: { logo: '/chat.png' } }) }));
jest.mock('@/pages/notificationChannels/services', () => ({ getSimplifiedItems: async () => [] }));
jest.mock('@/pages/notificationTemplates/services', () => ({}));
jest.mock('../../services', () => ({}));
jest.mock('../../pages/Form', () => () => null);
jest.mock('../../utils/normalizeValues', () => ({}));
jest.mock('./QuickCreateModal', () => () => null);
jest.mock('./useNotificationRules', () => () => ({}));

it('limits previews in the dropdown and selected rule while retaining all details and the rule ID', async () => {
  const configs = Array.from({ length: 100 }, (_, i) => ({ channel_id: 1, channel_ident: 'chat', user_names: [`user-${i + 1}`] }));
  const rules = [
    { id: 42, name: 'large', notify_configs: configs },
    { id: 43, name: 'small', notify_configs: configs.slice(0, 1) },
  ];
  const onChange = jest.fn();
  const { container } = render(
    <MemoryRouter>
      <Form onValuesChange={onChange}>
        <RuleDropdownSelect notificationRules={rules} />
      </Form>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByText('rule_select.select'));
  const overflow = await screen.findByText('+95');
  expect(screen.getByText('rule_select.total:100')).toBeTruthy();
  expect(screen.getAllByAltText('chat')).toHaveLength(6);
  expect(screen.queryByText('user-6')).toBeNull();
  fireEvent.mouseEnter(overflow);
  expect(await screen.findByText('user-100')).toBeTruthy();
  fireEvent.click(screen.getByText('large'));
  expect(onChange.mock.calls[0][0]).toEqual({ notify_rule_ids: [42] });
  expect(within(container).getByText('+95')).toBeTruthy();
  expect(within(container).getAllByAltText('chat')).toHaveLength(5);
});

it('shows extra content for both options and selections without changing rule IDs', async () => {
  const rules = [{ id: 42, name: 'mail' }];
  const onRulesLoaded = jest.fn();
  const onChange = jest.fn();
  const { container } = render(
    <MemoryRouter>
      <Form onValuesChange={onChange}>
        <RuleDropdownSelect notificationRules={rules} onRulesLoaded={onRulesLoaded} renderRuleExtra={(rule) => <span>status-{rule.id}</span>} />
      </Form>
    </MemoryRouter>,
  );
  expect(onRulesLoaded).toHaveBeenCalledWith(rules);
  fireEvent.click(screen.getByText('rule_select.select'));
  fireEvent.click(await screen.findByText('status-42'));
  expect(onChange.mock.calls[0][0]).toEqual({ notify_rule_ids: [42] });
  expect(within(container).getByText('status-42')).toBeTruthy();
});
