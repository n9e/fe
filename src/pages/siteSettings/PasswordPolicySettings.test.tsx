/** @jest-environment jsdom */

import React from 'react';
import { message } from 'antd';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CommonStateContext } from '@/App';
import PasswordPolicySettings from './PasswordPolicySettings';
import { getPasswordPolicy } from './passwordPolicy';
import { putPasswordPolicy } from './services';

jest.mock('@/App', () => ({ CommonStateContext: require('react').createContext({}) }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('./passwordPolicy', () => ({
  ...jest.requireActual('./passwordPolicy'),
  getPasswordPolicy: jest.fn(),
}));
jest.mock('@/utils/request', () => jest.fn());
jest.mock('./services', () => ({ putPasswordPolicy: jest.fn() }));

const current = { min_length: 8, max_length: 20, min_types: 2, required_types: [] };

function renderSettings(admin: boolean) {
  jest.mocked(getPasswordPolicy).mockResolvedValue(current);
  jest.mocked(putPasswordPolicy).mockResolvedValue({ success: true, err: '' });
  const context = { profile: { admin, roles: admin ? ['Admin'] : ['Viewer'] } } as React.ContextType<typeof CommonStateContext>;
  return render(
    <CommonStateContext.Provider value={context}>
      <PasswordPolicySettings />
    </CommonStateContext.Provider>,
  );
}

test('admin sees the active values and saves the policy independently', async () => {
  renderSettings(true);
  const min = await screen.findByLabelText('passwordPolicy.minLength');
  expect(min).toHaveValue('8');
  expect(screen.getByLabelText('passwordPolicy.maxLength')).toHaveValue('20');

  fireEvent.change(min, { target: { value: '12' } });
  fireEvent.click(screen.getByRole('checkbox', { name: 'passwordPolicy.types.digit' }));
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.save' }));

  await waitFor(() => expect(putPasswordPolicy).toHaveBeenCalledWith(JSON.stringify({ ...current, min_length: 12, required_types: ['digit'] })));
});

test('viewer can read the policy with disabled fields', async () => {
  renderSettings(false);
  expect(await screen.findByLabelText('passwordPolicy.minLength')).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'common:btn.save' })).toBeNull();
});

test('admin can retry loading the current policy from the card', async () => {
  jest.mocked(getPasswordPolicy).mockRejectedValueOnce(new Error('Unavailable'));
  renderSettings(true);
  fireEvent.click(await screen.findByRole('button', { name: 'passwordPolicy.retry' }));
  expect(await screen.findByLabelText('passwordPolicy.minLength')).toHaveValue('8');
  expect(getPasswordPolicy).toHaveBeenCalledTimes(2);
});

test('a response without a save acknowledgement preserves draft fields and repair state', async () => {
  jest.mocked(getPasswordPolicy).mockResolvedValueOnce({ ...current, needs_repair: true });
  jest.mocked(putPasswordPolicy).mockResolvedValueOnce({ success: false, err: '' });
  const success = jest.spyOn(message, 'success');
  const error = jest.spyOn(message, 'error');
  renderSettings(true);
  const min = await screen.findByLabelText('passwordPolicy.minLength');
  fireEvent.change(min, { target: { value: '12' } });
  fireEvent.click(screen.getByRole('button', { name: 'common:btn.save' }));
  await waitFor(() => expect(error).toHaveBeenCalledWith('passwordPolicy.saveFailed'));
  expect(success).not.toHaveBeenCalled();
  expect(min).toHaveValue('12');
  expect(screen.getByText('passwordPolicy.repair')).toBeInTheDocument();
  success.mockRestore();
  error.mockRestore();
});
